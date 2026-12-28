package main

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	_ "modernc.org/sqlite"
)

type uuidValue [16]byte

func newUUIDBytes() uuidValue {
	var b uuidValue
	if _, err := rand.Read(b[:]); err != nil {
		panic(err)
	}
	b[6] = (b[6] & 0x0f) | 0x40
	b[8] = (b[8] & 0x3f) | 0x80
	return b
}

func (u uuidValue) String() string {
	return fmt.Sprintf("%08x-%04x-%04x-%04x-%012x",
		u[0:4], u[4:6], u[6:8], u[8:10], u[10:16])
}

func (u uuidValue) simple() string {
	return hex.EncodeToString(u[:])
}

func newUUID() string {
	return newUUIDBytes().String()
}

func newSimpleUUID() string {
	return newUUIDBytes().simple()
}

func formatRFC3339(t time.Time) string {
	t = t.UTC()
	ns := t.Nanosecond()
	frac := ""
	switch {
	case ns == 0:
		frac = ""
	case ns%1_000_000 == 0:
		frac = fmt.Sprintf(".%03d", ns/1_000_000)
	case ns%1_000 == 0:
		frac = fmt.Sprintf(".%06d", ns/1_000)
	default:
		frac = fmt.Sprintf(".%09d", ns)
	}
	return t.Format("2006-01-02T15:04:05") + frac + "+00:00"
}

func nowRFC3339() string {
	return formatRFC3339(time.Now().UTC())
}

func ctEqual(a, b []byte) bool {
	if len(a) != len(b) {
		return false
	}
	return subtle.ConstantTimeCompare(a, b) == 1
}

func hashPasswordRounds(password, salt string, rounds int) string {
	current := salt + ":" + password
	for i := 0; i < rounds; i++ {
		sum := sha256.Sum256([]byte(current))
		current = hex.EncodeToString(sum[:])
	}
	return current
}

func hashPassword(password, salt string) string {
	return "v2$" + salt + "$" + hashPasswordRounds(password, salt, 100000)
}

func verifyPassword(password, stored string) bool {
	if strings.HasPrefix(stored, "v2$") {
		rest := stored[3:]
		salt, expected, ok := strings.Cut(rest, "$")
		if !ok {
			return false
		}
		actual := hashPasswordRounds(password, salt, 100000)
		return ctEqual([]byte(actual), []byte(expected))
	}
	salt, expected, ok := strings.Cut(stored, "$")
	if !ok {
		return true
	}
	actual := hashPasswordRounds(password, salt, 4096)
	return ctEqual([]byte(actual), []byte(expected))
}

func isProduction() bool {
	for _, name := range []string{"APP_ENV", "NOCTFLOW_ENV", "NODE_ENV"} {
		if v, ok := os.LookupEnv(name); ok {
			trimmed := strings.TrimSpace(v)
			if strings.EqualFold(trimmed, "production") || strings.EqualFold(trimmed, "prod") {
				return true
			}
		}
	}
	return false
}

var (
	encKeyOnce sync.Once
	encKey     [32]byte
)

func encryptionKeyBytes() []byte {
	encKeyOnce.Do(func() {
		var raw string
		found := false
		if v, ok := os.LookupEnv("ENCRYPTION_KEY"); ok && strings.TrimSpace(v) != "" {
			raw = v
			found = true
		} else if v, ok := os.LookupEnv("CREDENTIALS_KEY"); ok && strings.TrimSpace(v) != "" {
			raw = v
			found = true
		}
		if found {
			trimmed := strings.TrimSpace(raw)
			if isProduction() && (len(trimmed) < 16 || trimmed == "noctflow-dev-key-ganti-di-prod") {
				panic("ENCRYPTION_KEY tidak valid untuk mode produksi (minimal 16 karakter dan bukan default)")
			}
			encKey = sha256.Sum256([]byte(trimmed))
			return
		}
		if isProduction() {
			panic("ENCRYPTION_KEY wajib diset pada mode produksi")
		}
		if _, err := rand.Read(encKey[:]); err != nil {
			panic(err)
		}
	})
	return encKey[:]
}

func encryptSecret(plain string) (string, *apiErr) {
	key := encryptionKeyBytes()
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", jsonErr(http.StatusInternalServerError, "Key enkripsi tidak valid")
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", jsonErr(http.StatusInternalServerError, "Key enkripsi tidak valid")
	}
	nonce := make([]byte, 12)
	if _, err := rand.Read(nonce); err != nil {
		return "", jsonErr(http.StatusInternalServerError, "Gagal membuat nonce")
	}
	ct := gcm.Seal(nil, nonce, []byte(plain), nil)
	return base64.StdEncoding.EncodeToString(nonce) + ":" + base64.StdEncoding.EncodeToString(ct), nil
}

func decryptSecret(stored string) (string, bool) {
	nonceB64, ctB64, ok := strings.Cut(stored, ":")
	if !ok {
		return "", false
	}
	key := encryptionKeyBytes()
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", false
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", false
	}
	nonce, err := base64.StdEncoding.DecodeString(nonceB64)
	if err != nil || len(nonce) != gcm.NonceSize() {
		return "", false
	}
	ct, err := base64.StdEncoding.DecodeString(ctB64)
	if err != nil {
		return "", false
	}
	plain, err := gcm.Open(nil, nonce, ct, nil)
	if err != nil {
		return "", false
	}
	if !utf8.Valid(plain) {
		return "", false
	}
	return string(plain), true
}

func encodeURIComponent(input string) string {
	var out strings.Builder
	for i := 0; i < len(input); i++ {
		b := input[i]
		switch {
		case b >= 'A' && b <= 'Z', b >= 'a' && b <= 'z', b >= '0' && b <= '9', b == '-', b == '_', b == '.', b == '~':
			out.WriteByte(b)
		case b == ' ':
			out.WriteString("%20")
		default:
			out.WriteString(fmt.Sprintf("%%%02X", b))
		}
	}
	return out.String()
}

var errRateLimited = errors.New("rate limited")

type rateEntry struct {
	count uint32
	start time.Time
}

type rateLimiter struct {
	mu sync.Mutex
	m  map[string]rateEntry
}

func newRateLimiter() *rateLimiter {
	return &rateLimiter{m: make(map[string]rateEntry)}
}

func (l *rateLimiter) check(key string, maxRequests uint32, windowSecs uint64) error {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := time.Now()
	entry, ok := l.m[key]
	if !ok {
		entry = rateEntry{count: 0, start: now}
	}
	if now.Sub(entry.start) >= time.Duration(windowSecs)*time.Second {
		entry = rateEntry{count: 1, start: now}
		l.m[key] = entry
		return nil
	}
	if entry.count >= maxRequests {
		return errRateLimited
	}
	entry.count++
	l.m[key] = entry
	return nil
}

type liveLogsStore struct {
	mu sync.Mutex
	m  map[string][]string
}

func newLiveLogsStore() *liveLogsStore {
	return &liveLogsStore{m: make(map[string][]string)}
}

func (l *liveLogsStore) push(userID, line string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	q := l.m[userID]
	q = append(q, line)
	if len(q) > 200 {
		q = q[len(q)-200:]
	}
	l.m[userID] = q
}

func (l *liveLogsStore) snapshot(userID string) []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	q := l.m[userID]
	out := make([]string, len(q))
	copy(out, q)
	return out
}

type UserPublic struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Email     string `json:"email"`
	CreatedAt string `json:"created_at"`
}

type UserAuth struct {
	ID           string
	Name         string
	Email        string
	PasswordHash string
	CreatedAt    string
}

type Workflow struct {
	ID           string `json:"id"`
	UserID       string `json:"user_id"`
	Name         string `json:"name"`
	NodesJSON    string `json:"nodes_json"`
	EdgesJSON    string `json:"edges_json"`
	Active       int64  `json:"active"`
	IntervalSecs int64  `json:"interval_secs"`
	CronExpr     string `json:"cron_expr"`
	CreatedAt    string `json:"created_at"`
}

type Execution struct {
	ID         string `json:"id"`
	WorkflowID string `json:"workflow_id"`
	Status     string `json:"status"`
	InputJSON  string `json:"input_json"`
	LogsJSON   string `json:"logs_json"`
	DurationMs int64  `json:"duration_ms"`
	CreatedAt  string `json:"created_at"`
}

type CredentialPublic struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Service   string `json:"service"`
	CreatedAt string `json:"created_at"`
}

func initDB() *sql.DB {
	return openDatabase("noctflow.db?_pragma=busy_timeout(5000)")
}

func openDatabase(dsn string) *sql.DB {
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		panic("gagal konek sqlite")
	}
	db.SetMaxOpenConns(5)
	db.SetMaxIdleConns(5)
	if err := db.Ping(); err != nil {
		panic("gagal konek sqlite")
	}

	mustExec := func(query, errMsg string) {
		if _, err := db.Exec(query); err != nil {
			panic(errMsg)
		}
	}
	ignoreExec := func(query string) {
		_, _ = db.Exec(query)
	}

	mustExec(`CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            github_token TEXT NOT NULL DEFAULT '',
            github_username TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        )`, "gagal buat tabel users")
	mustExec(`CREATE TABLE IF NOT EXISTS sessions (
            token TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            expires_at TEXT NOT NULL
        )`, "gagal buat tabel sessions")
	mustExec(`CREATE TABLE IF NOT EXISTS workflows (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL DEFAULT '',
            name TEXT NOT NULL,
            nodes_json TEXT NOT NULL,
            edges_json TEXT NOT NULL,
            active INTEGER NOT NULL DEFAULT 1,
            interval_secs INTEGER NOT NULL DEFAULT 0,
            cron_expr TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
        )`, "gagal buat tabel workflows")
	ignoreExec("ALTER TABLE workflows ADD COLUMN interval_secs INTEGER NOT NULL DEFAULT 0")
	ignoreExec("ALTER TABLE workflows ADD COLUMN cron_expr TEXT NOT NULL DEFAULT ''")
	ignoreExec("ALTER TABLE users ADD COLUMN github_token TEXT NOT NULL DEFAULT ''")
	ignoreExec("ALTER TABLE users ADD COLUMN github_username TEXT NOT NULL DEFAULT ''")
	ignoreExec("ALTER TABLE executions ADD COLUMN input_json TEXT NOT NULL DEFAULT 'null'")
	mustExec(`CREATE TABLE IF NOT EXISTS executions (
            id TEXT PRIMARY KEY,
            workflow_id TEXT NOT NULL,
            user_id TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL,
            input_json TEXT NOT NULL DEFAULT 'null',
            logs_json TEXT NOT NULL,
            duration_ms INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        )`, "gagal buat tabel executions")
	mustExec(`CREATE TABLE IF NOT EXISTS credentials (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            name TEXT NOT NULL,
            service TEXT NOT NULL,
            secret TEXT NOT NULL,
            created_at TEXT NOT NULL
        )`, "gagal buat tabel credentials")
	ignoreExec("ALTER TABLE workflows ADD COLUMN user_id TEXT NOT NULL DEFAULT ''")
	ignoreExec("ALTER TABLE workflows ADD COLUMN active INTEGER NOT NULL DEFAULT 1")
	ignoreExec("ALTER TABLE executions ADD COLUMN user_id TEXT NOT NULL DEFAULT ''")
	ignoreExec("ALTER TABLE executions ADD COLUMN duration_ms INTEGER NOT NULL DEFAULT 0")

	return db
}

func scanWorkflow(scanner interface{ Scan(...any) error }) (Workflow, error) {
	var w Workflow
	err := scanner.Scan(&w.ID, &w.UserID, &w.Name, &w.NodesJSON, &w.EdgesJSON, &w.Active, &w.IntervalSecs, &w.CronExpr, &w.CreatedAt)
	return w, err
}

func scanExecution(scanner interface{ Scan(...any) error }) (Execution, error) {
	var e Execution
	err := scanner.Scan(&e.ID, &e.WorkflowID, &e.Status, &e.InputJSON, &e.LogsJSON, &e.DurationMs, &e.CreatedAt)
	return e, err
}

type server struct {
	db         *sql.DB
	liveLogs   *liveLogsStore
	rateLimits *rateLimiter
}

func (s *server) loadUserEnv(userID string) map[string]string {
	env := make(map[string]string)
	rows, err := s.db.Query("SELECT name, secret FROM credentials WHERE user_id = ?", userID)
	if err != nil {
		return env
	}
	defer rows.Close()
	type credRow struct{ name, secret string }
	var pairs []credRow
	for rows.Next() {
		var name, secret string
		if err := rows.Scan(&name, &secret); err != nil {
			return make(map[string]string)
		}
		pairs = append(pairs, credRow{name, secret})
	}
	if rows.Err() != nil {
		return make(map[string]string)
	}
	for _, p := range pairs {
		if plain, ok := decryptSecret(p.secret); ok {
			env[p.name] = plain
		}
	}
	return env
}

func (s *server) createSession(userID string) (string, error) {
	token := newSimpleUUID() + newSimpleUUID()
	expiresAt := formatRFC3339(time.Now().UTC().Add(7 * 24 * time.Hour))
	_, err := s.db.Exec("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", token, userID, expiresAt)
	if err != nil {
		return "", err
	}
	return token, nil
}

func (s *server) checkRateLimit(key string, maxRequests uint32, windowSecs uint64) *apiErr {
	if err := s.rateLimits.check(key, maxRequests, windowSecs); err != nil {
		return jsonErr(http.StatusTooManyRequests, "Terlalu banyak permintaan. Coba lagi beberapa saat.")
	}
	return nil
}

func extractBearer(headers http.Header) (string, bool) {
	raw := headers.Get("Authorization")
	if raw == "" {
		return "", false
	}
	if !strings.HasPrefix(raw, "Bearer ") {
		return "", false
	}
	return strings.TrimSpace(raw[len("Bearer "):]), true
}

func noAuthEnabled() bool {
	v, ok := os.LookupEnv("NO_AUTH")
	if !ok {
		return true
	}
	switch strings.ToLower(strings.TrimSpace(v)) {
	case "true", "1", "yes", "on":
		return true
	}
	return false
}

func isLocalhostRequest(r *http.Request) bool {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		host = r.RemoteAddr
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	if ip == nil {
		return false
	}
	return ip.IsLoopback()
}

const devAdminEmail = "admin@localhost"

func (s *server) ensureDevAdmin() (*UserPublic, *apiErr) {
	var id, name, createdAt string
	err := s.db.QueryRow("SELECT id, name, created_at FROM users WHERE email = ?", devAdminEmail).Scan(&id, &name, &createdAt)
	if err == nil {
		return &UserPublic{ID: id, Name: name, Email: devAdminEmail, CreatedAt: createdAt}, nil
	}
	if !errors.Is(err, sql.ErrNoRows) {
		return nil, jsonErr(http.StatusInternalServerError, "Database error")
	}
	id = newUUID()
	name = "Dev Admin"
	createdAt = nowRFC3339()
	pwHash := hashPassword(newSimpleUUID()+newSimpleUUID(), newSimpleUUID())
	if _, err := s.db.Exec("INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)", id, name, devAdminEmail, pwHash, createdAt); err != nil {
		if err := s.db.QueryRow("SELECT id, name, created_at FROM users WHERE email = ?", devAdminEmail).Scan(&id, &name, &createdAt); err != nil {
			return nil, jsonErr(http.StatusInternalServerError, "Database error")
		}
	}
	return &UserPublic{ID: id, Name: name, Email: devAdminEmail, CreatedAt: createdAt}, nil
}

func (s *server) requireUser(r *http.Request) (*UserPublic, *apiErr) {
	if noAuthEnabled() && isLocalhostRequest(r) {
		return s.ensureDevAdmin()
	}
	token, ok := extractBearer(r.Header)
	if !ok {
		return nil, jsonErr(http.StatusUnauthorized, "Silakan masuk terlebih dahulu")
	}
	var id, name, email, createdAt, expiresAt string
	err := s.db.QueryRow(`SELECT u.id, u.name, u.email, u.created_at, s.expires_at
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = ?`, token).Scan(&id, &name, &email, &createdAt, &expiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, jsonErr(http.StatusUnauthorized, "Sesi tidak valid")
	}
	if err != nil {
		return nil, jsonErr(http.StatusInternalServerError, "Database error")
	}
	if expiresAt < nowRFC3339() {
		_, _ = s.db.Exec("DELETE FROM sessions WHERE token = ?", token)
		return nil, jsonErr(http.StatusUnauthorized, "Sesi sudah kedaluwarsa")
	}
	return &UserPublic{ID: id, Name: name, Email: email, CreatedAt: createdAt}, nil
}

func (s *server) runAndStore(wf *Workflow, input any, live *liveLogsStore) (*Execution, error) {
	inputBytes, err := marshalJSON(input)
	inputJSON := "null"
	if err == nil {
		inputJSON = string(inputBytes)
	}
	env := s.loadUserEnv(wf.UserID)
	start := time.Now()
	status, logs := runWorkflow(wf.NodesJSON, wf.EdgesJSON, input, env)
	durationMs := time.Since(start).Milliseconds()
	rawLogs := "[]"
	if b, err := marshalJSON(logs); err == nil {
		rawLogs = string(b)
	}
	logsJSON := redactSecrets(rawLogs, env)

	exec := &Execution{
		ID:         newUUID(),
		WorkflowID: wf.ID,
		Status:     status,
		InputJSON:  redactSecrets(inputJSON, env),
		LogsJSON:   logsJSON,
		DurationMs: durationMs,
		CreatedAt:  nowRFC3339(),
	}

	_, err = s.db.Exec(`INSERT INTO executions (id, workflow_id, user_id, status, input_json, logs_json, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		exec.ID, exec.WorkflowID, wf.UserID, exec.Status, exec.InputJSON, exec.LogsJSON, exec.DurationMs, exec.CreatedAt)
	if err != nil {
		return nil, err
	}

	if live != nil {
		for _, l := range logs {
			line := fmt.Sprintf("[%s] %s (%s): %s", wf.Name, l.NodeID, l.Status, l.Output)
			line = redactSecrets(line, env)
			live.push(wf.UserID, line)
		}
	}
	return exec, nil
}

type RegisterReq struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var payload RegisterReq
	if e := decodeRequiredJSON(r, &payload, "name", "email", "password"); e != nil {
		writeAPIErr(w, e)
		return
	}
	email := strings.ToLower(strings.TrimSpace(payload.Email))
	if e := s.checkRateLimit("register:"+email, 10, 60); e != nil {
		writeAPIErr(w, e)
		return
	}
	name := strings.TrimSpace(payload.Name)
	if name == "" || !strings.Contains(email, "@") || len(payload.Password) < 6 {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Nama wajib diisi, email valid, dan password minimal 6 karakter"))
		return
	}

	id := newUUID()
	salt := newSimpleUUID()
	pwHash := hashPassword(payload.Password, salt)
	createdAt := nowRFC3339()

	if _, err := s.db.Exec("INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
		id, name, email, pwHash, createdAt); err != nil {
		writeAPIErr(w, jsonErr(http.StatusConflict, "Email sudah terdaftar"))
		return
	}

	token, err := s.createSession(id)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Gagal membuat sesi"))
		return
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"token": token,
		"user":  UserPublic{ID: id, Name: name, Email: email, CreatedAt: createdAt},
	})
}

type LoginReq struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var payload LoginReq
	if e := decodeRequiredJSON(r, &payload, "email", "password"); e != nil {
		writeAPIErr(w, e)
		return
	}
	email := strings.ToLower(strings.TrimSpace(payload.Email))
	if e := s.checkRateLimit("login:"+email, 15, 60); e != nil {
		writeAPIErr(w, e)
		return
	}
	var u UserAuth
	err := s.db.QueryRow("SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?", email).
		Scan(&u.ID, &u.Name, &u.Email, &u.PasswordHash, &u.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		writeAPIErr(w, jsonErr(http.StatusUnauthorized, "Email atau password salah"))
		return
	}
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	if !verifyPassword(payload.Password, u.PasswordHash) {
		writeAPIErr(w, jsonErr(http.StatusUnauthorized, "Email atau password salah"))
		return
	}
	token, err := s.createSession(u.ID)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Gagal membuat sesi"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  UserPublic{ID: u.ID, Name: u.Name, Email: u.Email, CreatedAt: u.CreatedAt},
	})
}

func (s *server) handleLogout(w http.ResponseWriter, r *http.Request) {
	if token, ok := extractBearer(r.Header); ok {
		_, _ = s.db.Exec("DELETE FROM sessions WHERE token = ?", token)
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) handleMe(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	writeJSON(w, http.StatusOK, user)
}

type SetupReq struct {
	Name     string `json:"name"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *server) handleSetupStatus(w http.ResponseWriter, r *http.Request) {
	var count int64
	if err := s.db.QueryRow("SELECT COUNT(*) FROM users").Scan(&count); err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"needs_setup": count == 0})
}

func (s *server) handleSetup(w http.ResponseWriter, r *http.Request) {
	var payload SetupReq
	if e := decodeRequiredJSON(r, &payload, "name", "email", "password"); e != nil {
		writeAPIErr(w, e)
		return
	}
	if e := s.checkRateLimit("setup:global", 10, 60); e != nil {
		writeAPIErr(w, e)
		return
	}
	name := strings.TrimSpace(payload.Name)
	email := strings.ToLower(strings.TrimSpace(payload.Email))
	if name == "" || !strings.Contains(email, "@") || len(payload.Password) < 8 {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Nama wajib diisi, email valid, dan password minimal 8 karakter"))
		return
	}
	id := newUUID()
	pwHash := hashPassword(payload.Password, newSimpleUUID())
	createdAt := nowRFC3339()
	res, err := s.db.Exec(`INSERT INTO users (id, name, email, password_hash, created_at)
		SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users)`, id, name, email, pwHash, createdAt)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusConflict, "Email sudah terdaftar"))
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		writeAPIErr(w, jsonErr(http.StatusConflict, "Setup sudah dilakukan"))
		return
	}
	token, err := s.createSession(id)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Gagal membuat sesi"))
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"token": token,
		"user":  UserPublic{ID: id, Name: name, Email: email, CreatedAt: createdAt},
	})
}

func (s *server) handleDashboard(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	count := func(query string) int64 {
		var n int64
		if err := s.db.QueryRow(query, user.ID).Scan(&n); err != nil {
			return 0
		}
		return n
	}
	totalWf := count("SELECT COUNT(*) FROM workflows WHERE user_id = ?")
	activeWf := count("SELECT COUNT(*) FROM workflows WHERE user_id = ? AND active = 1")
	totalEx := count("SELECT COUNT(*) FROM executions WHERE user_id = ?")
	okEx := count("SELECT COUNT(*) FROM executions WHERE user_id = ? AND status = 'success'")
	failEx := count("SELECT COUNT(*) FROM executions WHERE user_id = ? AND status = 'failed'")

	recent := make([]Execution, 0)
	rows, err := s.db.Query(`SELECT id, workflow_id, status, input_json, logs_json, duration_ms, created_at
         FROM executions WHERE user_id = ? ORDER BY created_at DESC LIMIT 8`, user.ID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			ex, err := scanExecution(rows)
			if err != nil {
				recent = make([]Execution, 0)
				break
			}
			recent = append(recent, ex)
		}
		if rows.Err() != nil {
			recent = make([]Execution, 0)
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"total_workflows":       totalWf,
		"active_workflows":      activeWf,
		"total_executions":      totalEx,
		"successful_executions": okEx,
		"failed_executions":     failEx,
		"recent_executions":     recent,
	})
}

func (s *server) handleListWorkflows(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	rows, err := s.db.Query(`SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE user_id = ? ORDER BY created_at DESC`, user.ID)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	defer rows.Close()
	result := make([]Workflow, 0)
	for rows.Next() {
		wf, err := scanWorkflow(rows)
		if err != nil {
			writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
			return
		}
		result = append(result, wf)
	}
	if rows.Err() != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	writeJSON(w, http.StatusOK, result)
}

type CreateWorkflow struct {
	Name         string  `json:"name"`
	NodesJSON    string  `json:"nodes_json"`
	EdgesJSON    string  `json:"edges_json"`
	Active       *int64  `json:"active" serde:"default"`
	IntervalSecs *int64  `json:"interval_secs" serde:"default"`
	CronExpr     *string `json:"cron_expr"`
}

func (p *CreateWorkflow) activeValue() int64 {
	if p.Active != nil {
		return *p.Active
	}
	return 1
}

func (p *CreateWorkflow) intervalValue() int64 {
	if p.IntervalSecs != nil {
		v := *p.IntervalSecs
		if v < 0 {
			return 0
		}
		return v
	}
	return 0
}

func (p *CreateWorkflow) cronValue() string {
	if p.CronExpr != nil {
		return strings.TrimSpace(*p.CronExpr)
	}
	return ""
}

func (s *server) handleCreateWorkflow(w http.ResponseWriter, r *http.Request) {
	var payload CreateWorkflow
	if e := decodeRequiredJSON(r, &payload, "name", "nodes_json", "edges_json"); e != nil {
		writeAPIErr(w, e)
		return
	}
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	wf := Workflow{
		ID:           newUUID(),
		UserID:       user.ID,
		Name:         strings.TrimSpace(payload.Name),
		NodesJSON:    payload.NodesJSON,
		EdgesJSON:    payload.EdgesJSON,
		Active:       payload.activeValue(),
		IntervalSecs: payload.intervalValue(),
		CronExpr:     payload.cronValue(),
		CreatedAt:    nowRFC3339(),
	}
	if _, err := s.db.Exec(`INSERT INTO workflows (id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		wf.ID, wf.UserID, wf.Name, wf.NodesJSON, wf.EdgesJSON, wf.Active, wf.IntervalSecs, wf.CronExpr, wf.CreatedAt); err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Gagal simpan workflow"))
		return
	}
	writeJSON(w, http.StatusCreated, wf)
}

func (s *server) handleUpdateWorkflow(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	var payload CreateWorkflow
	if e := decodeRequiredJSON(r, &payload, "name", "nodes_json", "edges_json"); e != nil {
		writeAPIErr(w, e)
		return
	}
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	res, err := s.db.Exec(`UPDATE workflows SET name = ?, nodes_json = ?, edges_json = ?, active = ?, interval_secs = ?, cron_expr = ?
         WHERE id = ? AND user_id = ?`,
		strings.TrimSpace(payload.Name), payload.NodesJSON, payload.EdgesJSON,
		payload.activeValue(), payload.intervalValue(), payload.cronValue(), id, user.ID)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	affected, _ := res.RowsAffected()
	if affected == 0 {
		writeAPIErr(w, jsonErr(http.StatusNotFound, "Workflow tidak ditemukan"))
		return
	}
	wf, err := scanWorkflow(s.db.QueryRow(`SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at FROM workflows WHERE id = ?`, id))
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	writeJSON(w, http.StatusOK, wf)
}

func (s *server) handleDeleteWorkflow(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	id := r.PathValue("id")
	if _, err := s.db.Exec("DELETE FROM workflows WHERE id = ? AND user_id = ?", id, user.ID); err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) handleExecuteWorkflow(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	input, e := decodeOptionalJSON(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	wf, err := scanWorkflow(s.db.QueryRow(`SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE id = ? AND user_id = ?`, id, user.ID))
	if errors.Is(err, sql.ErrNoRows) {
		writeAPIErr(w, jsonErr(http.StatusNotFound, "Workflow tidak ditemukan"))
		return
	}
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	exec, err := s.runAndStore(&wf, input, s.liveLogs)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Eksekusi gagal"))
		return
	}
	writeJSON(w, http.StatusOK, exec)
}

func (s *server) handleWebhookTrigger(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	input, e := decodeOptionalJSON(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	if e := s.checkRateLimit("webhook:"+id, 60, 60); e != nil {
		writeAPIErr(w, emptyErr(http.StatusTooManyRequests))
		return
	}
	wf, err := scanWorkflow(s.db.QueryRow(`SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE id = ? AND active = 1`, id))
	if errors.Is(err, sql.ErrNoRows) {
		writeAPIErr(w, emptyErr(http.StatusNotFound))
		return
	}
	if err != nil {
		writeAPIErr(w, emptyErr(http.StatusInternalServerError))
		return
	}
	exec, err := s.runAndStore(&wf, input, s.liveLogs)
	if err != nil {
		writeAPIErr(w, emptyErr(http.StatusInternalServerError))
		return
	}
	writeJSON(w, http.StatusOK, exec)
}

func (s *server) handleCustomHookTrigger(w http.ResponseWriter, r *http.Request) {
	hookPath := r.PathValue("path")
	input, e := decodeOptionalJSON(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	target := strings.ToLower(strings.Trim(strings.TrimSpace(hookPath), "/"))
	if target == "" {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Webhook path kosong"))
		return
	}
	if e := s.checkRateLimit("hook:"+target, 60, 60); e != nil {
		writeAPIErr(w, e)
		return
	}
	rows, err := s.db.Query(`SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE active = 1 ORDER BY created_at DESC`)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	var all []Workflow
	for rows.Next() {
		wf, err := scanWorkflow(rows)
		if err != nil {
			rows.Close()
			writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
			return
		}
		all = append(all, wf)
	}
	if rows.Err() != nil {
		rows.Close()
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	rows.Close()

	var matched *Workflow
	for i := range all {
		wf := &all[i]
		nodesVal, err := decodeValueBytes([]byte(wf.NodesJSON))
		if err != nil {
			continue
		}
		nodesArr, ok := nodesVal.([]any)
		if !ok {
			continue
		}
		found := false
		for _, item := range nodesArr {
			nodeObj, ok := item.(map[string]any)
			if !ok {
				continue
			}
			ntype, _ := nodeObj["type"].(string)
			if ntype != "webhook" {
				continue
			}
			dataObj, _ := nodeObj["data"].(map[string]any)
			var pathVal string
			if dataObj != nil {
				if s, ok := dataObj["path"].(string); ok {
					pathVal = s
				}
			}
			p := strings.ToLower(strings.Trim(strings.TrimSpace(pathVal), "/"))
			if p != "" && p == target {
				found = true
				break
			}
		}
		if found {
			matched = wf
			break
		}
	}
	if matched == nil {
		writeAPIErr(w, jsonErr(http.StatusNotFound, "Workflow webhook tidak ditemukan"))
		return
	}
	exec, err := s.runAndStore(matched, input, s.liveLogs)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Eksekusi gagal"))
		return
	}
	writeJSON(w, http.StatusOK, exec)
}

func (s *server) handleListExecutions(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	id := r.PathValue("id")
	rows, err := s.db.Query(`SELECT id, workflow_id, status, input_json, logs_json, duration_ms, created_at
         FROM executions WHERE workflow_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 30`, id, user.ID)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	defer rows.Close()
	result := make([]Execution, 0)
	for rows.Next() {
		ex, err := scanExecution(rows)
		if err != nil {
			writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
			return
		}
		result = append(result, ex)
	}
	if rows.Err() != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (s *server) handleListAllExecutions(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	rows, err := s.db.Query(`SELECT id, workflow_id, status, input_json, logs_json, duration_ms, created_at
         FROM executions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`, user.ID)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	defer rows.Close()
	result := make([]Execution, 0)
	for rows.Next() {
		ex, err := scanExecution(rows)
		if err != nil {
			writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
			return
		}
		result = append(result, ex)
	}
	if rows.Err() != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (s *server) handleListCredentials(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	rows, err := s.db.Query(`SELECT id, name, service, created_at FROM credentials WHERE user_id = ? ORDER BY created_at DESC`, user.ID)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	defer rows.Close()
	result := make([]CredentialPublic, 0)
	for rows.Next() {
		var c CredentialPublic
		if err := rows.Scan(&c.ID, &c.Name, &c.Service, &c.CreatedAt); err != nil {
			writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
			return
		}
		result = append(result, c)
	}
	if rows.Err() != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	writeJSON(w, http.StatusOK, result)
}

type CreateCredential struct {
	Name    string `json:"name"`
	Service string `json:"service"`
	Secret  string `json:"secret"`
}

func (s *server) handleCreateCredential(w http.ResponseWriter, r *http.Request) {
	var payload CreateCredential
	if e := decodeRequiredJSON(r, &payload, "name", "service", "secret"); e != nil {
		writeAPIErr(w, e)
		return
	}
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	if strings.TrimSpace(payload.Name) == "" || strings.TrimSpace(payload.Secret) == "" {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Nama dan secret wajib diisi"))
		return
	}
	cred := CredentialPublic{
		ID:        newUUID(),
		Name:      strings.TrimSpace(payload.Name),
		Service:   strings.TrimSpace(payload.Service),
		CreatedAt: nowRFC3339(),
	}
	encrypted, e := encryptSecret(strings.TrimSpace(payload.Secret))
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	if _, err := s.db.Exec(`INSERT INTO credentials (id, user_id, name, service, secret, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
		cred.ID, user.ID, cred.Name, cred.Service, encrypted, cred.CreatedAt); err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Gagal simpan credential"))
		return
	}
	writeJSON(w, http.StatusCreated, cred)
}

func (s *server) handleDeleteCredential(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	id := r.PathValue("id")
	if _, err := s.db.Exec("DELETE FROM credentials WHERE id = ? AND user_id = ?", id, user.ID); err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func writeRedirect(w http.ResponseWriter, location string) {
	w.Header().Set("Location", location)
	w.WriteHeader(http.StatusTemporaryRedirect)
}

func githubOAuthConfigured() bool {
	return strings.TrimSpace(os.Getenv("GITHUB_CLIENT_ID")) != "" && strings.TrimSpace(os.Getenv("GITHUB_CLIENT_SECRET")) != ""
}

func (s *server) handleGithubAuthRedirect(w http.ResponseWriter, r *http.Request) {
	if !githubOAuthConfigured() {
		writeAPIErr(w, jsonErr(http.StatusServiceUnavailable, "GitHub OAuth belum dikonfigurasi"))
		return
	}
	clientID := os.Getenv("GITHUB_CLIENT_ID")
	redirect, ok := os.LookupEnv("GITHUB_REDIRECT_URI")
	if !ok {
		redirect = "http://localhost:3000/api/auth/github/callback"
	}
	target := fmt.Sprintf("https://github.com/login/oauth/authorize?client_id=%s&redirect_uri=%s&scope=repo,read:user,user:email", clientID, redirect)
	writeRedirect(w, target)
}

func (s *server) handleGithubAuthCallback(w http.ResponseWriter, r *http.Request) {
	frontend := "http://localhost:5173"
	if v, ok := os.LookupEnv("FRONTEND_URL"); ok {
		frontend = v
	}
	if !githubOAuthConfigured() {
		writeRedirect(w, frontend+"?gh_error=not_configured")
		return
	}
	rawQuery := r.URL.RawQuery
	var code string
	seenCode := false
	if rawQuery != "" {
		for _, pair := range strings.Split(rawQuery, "&") {
			if pair == "" {
				continue
			}
			k, v, hasEq := strings.Cut(pair, "=")
			decK, err := url.QueryUnescape(k)
			if err != nil {
				writeAPIErr(w, textErr(http.StatusBadRequest, "Failed to deserialize query string"))
				return
			}
			if decK != "code" {
				continue
			}
			if seenCode {
				writeAPIErr(w, textErr(http.StatusBadRequest, "Failed to deserialize query string: duplicate field `code`"))
				return
			}
			seenCode = true
			if hasEq {
				decV, err := url.QueryUnescape(v)
				if err != nil {
					writeAPIErr(w, textErr(http.StatusBadRequest, "Failed to deserialize query string"))
					return
				}
				code = decV
			} else {
				code = ""
			}
		}
	}
	if !seenCode {
		writeAPIErr(w, textErr(http.StatusBadRequest, "Failed to deserialize query string: missing field `code`"))
		return
	}
	clientID := os.Getenv("GITHUB_CLIENT_ID")
	clientSecret := os.Getenv("GITHUB_CLIENT_SECRET")

	client := &http.Client{Transport: func() http.RoundTripper {
		tr := http.DefaultTransport.(*http.Transport).Clone()
		tr.DisableCompression = true
		return tr
	}()}
	tokenPayload, _ := marshalJSON(map[string]any{
		"client_id":     clientID,
		"client_secret": clientSecret,
		"code":          code,
	})
	tokenReq, err := http.NewRequest(http.MethodPost, "https://github.com/login/oauth/access_token", bytes.NewReader(tokenPayload))
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=token_req")
		return
	}
	tokenReq.Header.Set("Accept", "application/json")
	tokenReq.Header.Set("Content-Type", "application/json")
	tokenResp, err := client.Do(tokenReq)
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=token_req")
		return
	}
	bodyBytes, err := io.ReadAll(tokenResp.Body)
	tokenResp.Body.Close()
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=token_parse")
		return
	}
	tokenJSON, err := decodeValueBytes(bodyBytes)
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=token_parse")
		return
	}
	tokenObj, _ := tokenJSON.(map[string]any)
	ghToken, ok := tokenObj["access_token"].(string)
	if !ok {
		writeRedirect(w, frontend+"?gh_error=no_token")
		return
	}

	userReq, err := http.NewRequest(http.MethodGet, "https://api.github.com/user", nil)
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=user_req")
		return
	}
	userReq.Header.Set("User-Agent", "NoctFlow")
	userReq.Header.Set("Authorization", "Bearer "+ghToken)
	userResp, err := client.Do(userReq)
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=user_req")
		return
	}
	userBody, err := io.ReadAll(userResp.Body)
	userResp.Body.Close()
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=user_parse")
		return
	}
	userJSON, err := decodeValueBytes(userBody)
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=user_parse")
		return
	}
	userObj, _ := userJSON.(map[string]any)
	ghLogin := "github-user"
	if v, ok := userObj["login"].(string); ok {
		ghLogin = v
	}
	ghName := ghLogin
	if v, ok := userObj["name"].(string); ok {
		ghName = v
	}
	email := strings.ToLower(ghLogin) + "@users.noreply.github.com"
	if v, ok := userObj["email"].(string); ok {
		email = strings.ToLower(v)
	}

	var existingID string
	err = s.db.QueryRow("SELECT id FROM users WHERE email = ?", email).Scan(&existingID)
	exists := err == nil

	encGH, encErr := encryptSecret(ghToken)
	if encErr != nil {
		encGH = ""
	}

	var userID string
	if exists {
		userID = existingID
		_, _ = s.db.Exec("UPDATE users SET github_token = ?, github_username = ? WHERE id = ?", encGH, ghLogin, userID)
	} else {
		userID = newUUID()
		now := nowRFC3339()
		_, _ = s.db.Exec(`INSERT INTO users (id, name, email, password_hash, github_token, github_username, created_at) VALUES (?, ?, ?, '', ?, ?, ?)`,
			userID, ghName, email, encGH, ghLogin, now)
	}

	sessToken, err := s.createSession(userID)
	if err != nil {
		writeRedirect(w, frontend+"?gh_error=session")
		return
	}
	writeRedirect(w, frontend+"?gh_token="+sessToken)
}

type PushGithubReq struct {
	Repo   string  `json:"repo"`
	Path   *string `json:"path" serde:"default"`
	Branch *string `json:"branch" serde:"default"`
}

func (s *server) handlePushWorkflowGithub(w http.ResponseWriter, r *http.Request) {
	var payload PushGithubReq
	if e := decodeRequiredJSON(r, &payload, "repo"); e != nil {
		writeAPIErr(w, e)
		return
	}
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	var storedGHToken string
	err := s.db.QueryRow("SELECT github_token FROM users WHERE id = ?", user.ID).Scan(&storedGHToken)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		storedGHToken = ""
	}
	if errors.Is(err, sql.ErrNoRows) {
		storedGHToken = ""
	}
	ghToken, ok := decryptSecret(storedGHToken)
	if !ok {
		ghToken = ""
	}
	if ghToken == "" {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Akun belum terhubung dengan GitHub"))
		return
	}

	id := r.PathValue("id")
	wf, err := scanWorkflow(s.db.QueryRow(`SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at FROM workflows WHERE id = ? AND user_id = ?`, id, user.ID))
	if errors.Is(err, sql.ErrNoRows) {
		writeAPIErr(w, jsonErr(http.StatusNotFound, "Workflow tidak ditemukan"))
		return
	}
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}

	nodesVal, err := decodeValueBytes([]byte(wf.NodesJSON))
	if err != nil {
		nodesVal = []any{}
	}
	edgesVal, err := decodeValueBytes([]byte(wf.EdgesJSON))
	if err != nil {
		edgesVal = []any{}
	}
	contentJSONBytes, err := marshalPrettyJSON(map[string]any{
		"name":          wf.Name,
		"active":        wf.Active,
		"interval_secs": wf.IntervalSecs,
		"cron_expr":     wf.CronExpr,
		"nodes":         nodesVal,
		"edges":         edgesVal,
	})
	contentJSON := ""
	if err == nil {
		contentJSON = string(contentJSONBytes)
	}
	encoded := base64.StdEncoding.EncodeToString([]byte(contentJSON))
	filePath := fmt.Sprintf("workflows/%s.json", wf.ID)
	if payload.Path != nil {
		filePath = *payload.Path
	}
	branch := "main"
	if payload.Branch != nil {
		branch = *payload.Branch
	}
	apiURL := fmt.Sprintf("https://api.github.com/repos/%s/contents/%s", strings.TrimSpace(payload.Repo), filePath)

	client := &http.Client{Transport: func() http.RoundTripper {
		tr := http.DefaultTransport.(*http.Transport).Clone()
		tr.DisableCompression = true
		return tr
	}()}

	sha := ""
	refQuery := url.Values{}
	refQuery.Set("ref", branch)
	getURL := apiURL + "?" + refQuery.Encode()
	getReq, err := http.NewRequest(http.MethodGet, getURL, nil)
	if err == nil {
		getReq.Header.Set("User-Agent", "NoctFlow")
		getReq.Header.Set("Authorization", "Bearer "+ghToken)
		if resp, err := client.Do(getReq); err == nil {
			if resp.StatusCode >= 200 && resp.StatusCode <= 299 {
				body, err := io.ReadAll(resp.Body)
				if err == nil {
					if v, err := decodeValueBytes(body); err == nil {
						if obj, ok := v.(map[string]any); ok {
							if s, ok := obj["sha"].(string); ok {
								sha = s
							}
						}
					}
				}
			}
			resp.Body.Close()
		}
	}

	bodyMap := map[string]any{
		"message": fmt.Sprintf("sync workflow %s", wf.Name),
		"content": encoded,
		"branch":  branch,
	}
	if sha != "" {
		bodyMap["sha"] = sha
	}
	bodyBytes, _ := marshalJSON(bodyMap)
	putReq, err := http.NewRequest(http.MethodPut, apiURL, bytes.NewReader(bodyBytes))
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusBadGateway, err.Error()))
		return
	}
	putReq.Header.Set("User-Agent", "NoctFlow")
	putReq.Header.Set("Authorization", "Bearer "+ghToken)
	putReq.Header.Set("Content-Type", "application/json")
	putResp, err := client.Do(putReq)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusBadGateway, err.Error()))
		return
	}
	putResp.Body.Close()
	if putResp.StatusCode < 200 || putResp.StatusCode > 299 {
		writeAPIErr(w, jsonErr(http.StatusBadGateway, "Gagal push ke GitHub"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":   true,
		"path": filePath,
		"repo": payload.Repo,
	})
}

type TestNodeReq struct {
	Node  NodeItem `json:"node"`
	Input any      `json:"input" serde:"default"`
}

func (s *server) handleTestSingleNode(w http.ResponseWriter, r *http.Request) {
	var payload TestNodeReq
	if e := decodeRequiredJSON(r, &payload, "node"); e != nil {
		writeAPIErr(w, e)
		return
	}
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	env := s.loadUserEnv(user.ID)
	start := time.Now()
	log := runSingleNode(payload.Node, payload.Input, env)
	durationMs := time.Since(start).Milliseconds()
	writeJSON(w, http.StatusOK, map[string]any{
		"log":         log,
		"duration_ms": durationMs,
	})
}

type GenerateWorkflowAiReq struct {
	Prompt         string  `json:"prompt"`
	BaseURL        *string `json:"base_url" serde:"default"`
	Model          string  `json:"model"`
	CredentialName *string `json:"credential_name" serde:"default"`
}

const workflowGeneratorSystemPrompt = `You are a workflow generator for NoctFlow.
Respond with ONLY a single valid JSON object and NO markdown fences, NO explanations.
Format:
{
  "name": "Short workflow name",
  "cron_expr": "",
  "nodes": [
    {
      "id": "1",
      "type": "trigger",
      "position": { "x": 200, "y": 60 },
      "data": { "label": "Start", "nodeType": "trigger" }
    }
  ],
  "edges": [
    { "id": "e1", "source": "1", "target": "2", "source_handle": null }
  ]
}
Supported node types and their data fields:
- trigger: { label, nodeType }
- webhook: { label, nodeType, path }
- http_request: { label, nodeType, method, url, headers, body, timeout_secs }
- shell: { label, nodeType, command, timeout_secs }
- condition: { label, nodeType, operator ("contains"|"equals"|"not_contains"|"not_empty"), value } (edges use source_handle "true" or "false")
- wait: { label, nodeType, seconds }
- set: { label, nodeType, json }
- notify: { label, nodeType, provider ("discord"|"telegram"), webhook_url, bot_token, chat_id, message, timeout_secs }
- ai_agent: { label, nodeType, base_url, model, api_key, system_prompt, prompt, timeout_secs }
Action nodes may also route failure via edge source_handle "error".
Use {{ $env.NAME }} placeholders for secrets (never invent real keys).
Use string IDs for nodes and edges, and vertical spacing of ~140px on y axis.`

func stripCodeFences(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if strings.HasPrefix(trimmed, "```") {
		afterOpen := trimmed[3:]
		content := afterOpen
		if strings.HasPrefix(afterOpen, "json") {
			content = afterOpen[4:]
		} else if strings.HasPrefix(afterOpen, "JSON") {
			content = afterOpen[4:]
		}
		content = strings.TrimLeft(content, "\r\n")
		if strings.HasSuffix(content, "```") {
			inner := content[:len(content)-3]
			return strings.TrimSpace(inner)
		}
		return strings.TrimSpace(content)
	}
	return trimmed
}

func (s *server) handleGenerateWorkflowAi(w http.ResponseWriter, r *http.Request) {
	var payload GenerateWorkflowAiReq
	if e := decodeRequiredJSON(r, &payload, "prompt", "model"); e != nil {
		writeAPIErr(w, e)
		return
	}
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	userPrompt := strings.TrimSpace(payload.Prompt)
	if userPrompt == "" {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Instruksi workflow tidak boleh kosong"))
		return
	}

	baseURL := "https://api.openai.com/v1"
	if payload.BaseURL != nil {
		if trimmed := strings.TrimSpace(*payload.BaseURL); trimmed != "" {
			baseURL = trimmed
		}
	}
	model := strings.TrimSpace(payload.Model)
	if model == "" {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Model tidak boleh kosong"))
		return
	}

	apiKey := ""
	if payload.CredentialName != nil {
		credName := strings.TrimSpace(*payload.CredentialName)
		if credName != "" {
			env := s.loadUserEnv(user.ID)
			secret, ok := env[credName]
			if !ok {
				writeAPIErr(w, jsonErr(http.StatusBadRequest, fmt.Sprintf("Credential '%s' tidak ditemukan", credName)))
				return
			}
			apiKey = secret
		}
	}

	client := &http.Client{Timeout: 30 * time.Second, Transport: func() http.RoundTripper {
		tr := http.DefaultTransport.(*http.Transport).Clone()
		tr.DisableCompression = true
		return tr
	}()}
	rawContent, err := callChatCompletions(client, baseURL, model, apiKey, workflowGeneratorSystemPrompt, userPrompt, 30, 2048)
	if err != nil {
		tempEnv := make(map[string]string)
		if apiKey != "" {
			tempEnv["key"] = apiKey
		}
		writeAPIErr(w, jsonErr(http.StatusBadGateway, redactSecrets(err.Error(), tempEnv)))
		return
	}

	cleaned := stripCodeFences(rawContent)
	parsed, err := decodeValueBytes([]byte(cleaned))
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusBadGateway, fmt.Sprintf("Model mengembalikan JSON tidak valid: %v", err)))
		return
	}
	parsedObj, _ := parsed.(map[string]any)

	name := "Workflow AI"
	if v, ok := parsedObj["name"].(string); ok {
		trimmed := strings.TrimSpace(v)
		if trimmed != "" {
			name = trimmed
		}
	}
	cronExpr := ""
	if v, ok := parsedObj["cron_expr"].(string); ok {
		cronExpr = strings.TrimSpace(v)
	}
	nodes, ok := parsedObj["nodes"].([]any)
	if !ok {
		writeAPIErr(w, jsonErr(http.StatusBadGateway, "JSON hasil AI tidak memiliki array nodes"))
		return
	}
	edges, ok := parsedObj["edges"].([]any)
	if !ok {
		writeAPIErr(w, jsonErr(http.StatusBadGateway, "JSON hasil AI tidak memiliki array edges"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"name":      name,
		"cron_expr": cronExpr,
		"nodes":     nodes,
		"edges":     edges,
	})
}

type BugReportReq struct {
	Title       string  `json:"title"`
	Description string  `json:"description"`
	Steps       *string `json:"steps" serde:"default"`
	Meta        *string `json:"meta" serde:"default"`
}

func takeChars(s string, n int) string {
	runes := []rune(s)
	if len(runes) <= n {
		return s
	}
	return string(runes[:n])
}

func (s *server) handleSubmitBugReport(w http.ResponseWriter, r *http.Request) {
	var payload BugReportReq
	if e := decodeRequiredJSON(r, &payload, "title", "description"); e != nil {
		writeAPIErr(w, e)
		return
	}
	title := strings.TrimSpace(payload.Title)
	description := strings.TrimSpace(payload.Description)
	if title == "" || description == "" {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Judul dan deskripsi bug wajib diisi"))
		return
	}
	if utf8.RuneCountInString(title) > 160 || utf8.RuneCountInString(description) > 3000 {
		writeAPIErr(w, jsonErr(http.StatusBadRequest, "Judul maks 160 karakter dan deskripsi maks 3000 karakter"))
		return
	}

	userOpt, userErr := s.requireUser(r)
	reporterKey := "anon"
	reporterLabel := "Anonim"
	if userErr == nil && userOpt != nil {
		reporterKey = userOpt.ID
		reporterLabel = fmt.Sprintf("%s <%s>", userOpt.Name, userOpt.Email)
	}
	if e := s.checkRateLimit("bug:"+reporterKey, 4, 60); e != nil {
		writeAPIErr(w, e)
		return
	}

	var steps *string
	if payload.Steps != nil {
		v := strings.TrimSpace(*payload.Steps)
		if v != "" {
			taken := takeChars(v, 2000)
			steps = &taken
		}
	}
	var meta *string
	if payload.Meta != nil {
		v := strings.TrimSpace(*payload.Meta)
		if v != "" {
			taken := takeChars(v, 400)
			meta = &taken
		}
	}

	message := fmt.Sprintf("[NoctFlow Bug Report]\nJudul: %s\nPelapor: %s\n\nDeskripsi:\n%s", title, reporterLabel, description)
	if steps != nil {
		message += "\n\nLangkah Reproduksi:\n" + *steps
	}
	if meta != nil {
		message += "\n\nInfo:\n" + *meta
	}

	client := &http.Client{Timeout: 10 * time.Second}
	delivered := false

	if webhookURL, ok := os.LookupEnv("BUG_WEBHOOK_URL"); ok {
		trimmed := strings.TrimSpace(webhookURL)
		if trimmed != "" {
			discordText := takeChars(message, 1950)
			bodyBytes, _ := marshalJSON(map[string]any{"content": discordText})
			if req, err := http.NewRequest(http.MethodPost, trimmed, bytes.NewReader(bodyBytes)); err == nil {
				req.Header.Set("Content-Type", "application/json")
				if resp, err := client.Do(req); err == nil {
					if resp.StatusCode >= 200 && resp.StatusCode <= 299 {
						delivered = true
					}
					resp.Body.Close()
				}
			}
		}
	}

	if tgToken, ok1 := os.LookupEnv("BUG_TELEGRAM_TOKEN"); ok1 {
		if tgChat, ok2 := os.LookupEnv("BUG_TELEGRAM_CHAT_ID"); ok2 {
			tokenT := strings.TrimSpace(tgToken)
			chatT := strings.TrimSpace(tgChat)
			if tokenT != "" && chatT != "" {
				tgURL := fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", tokenT)
				tgText := takeChars(message, 3800)
				bodyBytes, _ := marshalJSON(map[string]any{"chat_id": chatT, "text": tgText})
				if req, err := http.NewRequest(http.MethodPost, tgURL, bytes.NewReader(bodyBytes)); err == nil {
					req.Header.Set("Content-Type", "application/json")
					if resp, err := client.Do(req); err == nil {
						if resp.StatusCode >= 200 && resp.StatusCode <= 299 {
							delivered = true
						}
						resp.Body.Close()
					}
				}
			}
		}
	}

	var issueBody strings.Builder
	issueBody.WriteString(fmt.Sprintf("**Deskripsi**\n%s\n", description))
	if steps != nil {
		issueBody.WriteString(fmt.Sprintf("\n**Langkah Reproduksi**\n%s\n", *steps))
	}
	if meta != nil {
		issueBody.WriteString(fmt.Sprintf("\n**Info**\n%s\n", *meta))
	}
	fallbackURL := fmt.Sprintf("https://github.com/N0CT1C-S/NoctFlow/issues/new?title=%s&body=%s",
		encodeURIComponent(title), encodeURIComponent(issueBody.String()))

	writeJSON(w, http.StatusOK, map[string]any{
		"ok":           true,
		"delivered":    delivered,
		"fallback_url": fallbackURL,
	})
}

func (s *server) handleLatestLiveLogs(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	logs := s.liveLogs.snapshot(user.ID)
	writeJSON(w, http.StatusOK, logs)
}

func (s *server) handleReplayExecution(w http.ResponseWriter, r *http.Request) {
	user, e := s.requireUser(r)
	if e != nil {
		writeAPIErr(w, e)
		return
	}
	id := r.PathValue("id")
	row, err := scanExecution(s.db.QueryRow(`SELECT id, workflow_id, status, input_json, logs_json, duration_ms, created_at
         FROM executions WHERE id = ? AND user_id = ?`, id, user.ID))
	if errors.Is(err, sql.ErrNoRows) {
		writeAPIErr(w, jsonErr(http.StatusNotFound, "Eksekusi tidak ditemukan"))
		return
	}
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	wf, err := scanWorkflow(s.db.QueryRow(`SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at
         FROM workflows WHERE id = ? AND user_id = ?`, row.WorkflowID, user.ID))
	if errors.Is(err, sql.ErrNoRows) {
		writeAPIErr(w, jsonErr(http.StatusNotFound, "Workflow tidak ditemukan"))
		return
	}
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Database error"))
		return
	}
	input, err := decodeValueBytes([]byte(row.InputJSON))
	if err != nil {
		input = nil
	}
	exec, err := s.runAndStore(&wf, input, s.liveLogs)
	if err != nil {
		writeAPIErr(w, jsonErr(http.StatusInternalServerError, "Gagal replay workflow"))
		return
	}
	writeJSON(w, http.StatusOK, exec)
}

func parseU32(s string) (uint32, bool) {
	if strings.HasPrefix(s, "+") {
		s = s[1:]
	}
	if s == "" {
		return 0, false
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return 0, false
		}
	}
	v, err := strconv.ParseUint(s, 10, 32)
	if err != nil {
		return 0, false
	}
	return uint32(v), true
}

func cronMatchField(field string, val uint32) bool {
	f := strings.TrimSpace(field)
	if f == "*" {
		return true
	}
	for _, rawPart := range strings.Split(f, ",") {
		part := strings.TrimSpace(rawPart)
		if strings.HasPrefix(part, "*/") {
			stepStr := part[2:]
			if step, ok := parseU32(stepStr); ok && step > 0 && val%step == 0 {
				return true
			}
			continue
		}
		if a, b, found := strings.Cut(part, "-"); found {
			start, ok1 := parseU32(strings.TrimSpace(a))
			end, ok2 := parseU32(strings.TrimSpace(b))
			if ok1 && ok2 && val >= start && val <= end {
				return true
			}
			continue
		}
		if n, ok := parseU32(part); ok && val == n {
			return true
		}
	}
	return false
}

func cronMatchesNow(expr string, now time.Time) bool {
	parts := strings.Fields(expr)
	if len(parts) != 5 {
		return false
	}
	now = now.UTC()
	dow := uint32(now.Weekday())
	return cronMatchField(parts[0], uint32(now.Minute())) &&
		cronMatchField(parts[1], uint32(now.Hour())) &&
		cronMatchField(parts[2], uint32(now.Day())) &&
		cronMatchField(parts[3], uint32(now.Month())) &&
		cronMatchField(parts[4], dow)
}

func (s *server) startScheduler() {
	go func() {
		lastRun := make(map[string]time.Time)
		lastCronMin := make(map[string]string)
		running := make(map[string]bool)
		var runMu sync.Mutex
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for range ticker.C {
			rows, err := s.db.Query(`SELECT id, user_id, name, nodes_json, edges_json, active, interval_secs, cron_expr, created_at FROM workflows WHERE active = 1`)
			if err != nil {
				continue
			}
			var wfs []Workflow
			scanErr := false
			for rows.Next() {
				wf, err := scanWorkflow(rows)
				if err != nil {
					scanErr = true
					break
				}
				wfs = append(wfs, wf)
			}
			if rows.Err() != nil {
				scanErr = true
			}
			rows.Close()
			if scanErr {
				continue
			}

			now := time.Now()
			utcNow := now.UTC()
			minKey := utcNow.Format("2006-01-02 15:04")
			for _, wf := range wfs {
				runMu.Lock()
				isRunning := running[wf.ID]
				runMu.Unlock()
				if isRunning {
					continue
				}
				intervalDue := false
				if wf.IntervalSecs > 0 {
					minInterval := wf.IntervalSecs
					if minInterval < 10 {
						minInterval = 10
					}
					if prev, ok := lastRun[wf.ID]; ok {
						if int64(now.Sub(prev)/time.Second) >= minInterval {
							intervalDue = true
						}
					} else {
						lastRun[wf.ID] = now
					}
				}
				cronDue := false
				if strings.TrimSpace(wf.CronExpr) != "" && cronMatchesNow(wf.CronExpr, utcNow) {
					if prev, ok := lastCronMin[wf.ID]; !ok || prev != minKey {
						cronDue = true
					}
				}
				continuousDue := false
				if wf.IntervalSecs <= 0 && strings.TrimSpace(wf.CronExpr) == "" {
					if prev, ok := lastRun[wf.ID]; ok {
						if int64(now.Sub(prev)/time.Second) >= 10 {
							continuousDue = true
						}
					} else {
						lastRun[wf.ID] = now
					}
				}
				if intervalDue || cronDue || continuousDue {
					if intervalDue || continuousDue {
						lastRun[wf.ID] = now
					}
					if cronDue {
						lastCronMin[wf.ID] = minKey
					}
					runMu.Lock()
					running[wf.ID] = true
					runMu.Unlock()
					wfCopy := wf
					go func() {
						defer func() {
							runMu.Lock()
							delete(running, wfCopy.ID)
							runMu.Unlock()
						}()
						_, _ = s.runAndStore(&wfCopy, map[string]any{"trigger": "schedule"}, s.liveLogs)
					}()
				}
			}
		}
	}()
}

func securityHeadersMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("x-content-type-options", "nosniff")
		w.Header().Set("x-frame-options", "DENY")
		w.Header().Set("referrer-policy", "no-referrer")
		next.ServeHTTP(w, r)
	})
}

func validHeaderValue(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		b := s[i]
		if !(b >= 32 && b < 127 || b == '\t') {
			return false
		}
	}
	return true
}

func parseAllowedOrigins() []string {
	raw := "http://localhost:5173"
	if v, ok := os.LookupEnv("ALLOWED_ORIGINS"); ok {
		raw = v
	} else if v, ok := os.LookupEnv("ALLOWED_ORIGIN"); ok {
		raw = v
	}
	origins := make([]string, 0)
	for _, part := range strings.Split(raw, ",") {
		p := strings.TrimSpace(part)
		if p == "" || p == "*" || !validHeaderValue(p) {
			continue
		}
		origins = append(origins, p)
	}
	if len(origins) == 0 {
		origins = []string{"http://localhost:5173"}
	}
	return origins
}

func corsOriginAllowed(origin string, origins []string) bool {
	for _, o := range origins {
		if o == origin {
			return true
		}
	}
	return false
}

func corsMiddleware(next http.Handler, origins []string) http.Handler {
	const allowMethodsHeader = "GET,POST,PUT,DELETE,OPTIONS"
	const allowHeadersHeader = "authorization,content-type"
	const varyHeader = "origin, access-control-request-method, access-control-request-headers"
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		originAllowed := origin != "" && corsOriginAllowed(origin, origins)
		if r.Method == http.MethodOptions {
			if originAllowed {
				w.Header().Set("Access-Control-Allow-Origin", origin)
			}
			w.Header().Set("Access-Control-Allow-Methods", allowMethodsHeader)
			w.Header().Set("Access-Control-Allow-Headers", allowHeadersHeader)
			w.Header().Set("Vary", varyHeader)
			w.WriteHeader(http.StatusOK)
			return
		}
		w.Header().Set("Vary", varyHeader)
		if originAllowed {
			w.Header().Set("Access-Control-Allow-Origin", origin)
		}
		next.ServeHTTP(w, r)
	})
}

type routeEntry struct {
	methods  map[string]http.HandlerFunc
	allow    string
	pattern  []string
	wildcard bool
}

type appRouter struct {
	exact   map[string]*routeEntry
	dynamic []*routeEntry
}

func makeRouteEntry(allow string) *routeEntry {
	return &routeEntry{methods: map[string]http.HandlerFunc{}, allow: allow}
}

func (r *appRouter) add(pattern string, e *routeEntry) {
	if strings.HasSuffix(pattern, "/*path") {
		p := strings.TrimSuffix(pattern, "*path")
		e.pattern = strings.Split(strings.TrimPrefix(p, "/"), "/")
		if len(e.pattern) > 0 && e.pattern[len(e.pattern)-1] == "" {
			e.pattern = e.pattern[:len(e.pattern)-1]
		}
		e.wildcard = true
		r.dynamic = append(r.dynamic, e)
		return
	}
	parts := strings.Split(strings.TrimPrefix(pattern, "/"), "/")
	hasParam := false
	for _, p := range parts {
		if strings.HasPrefix(p, ":") || strings.HasPrefix(p, "*") {
			hasParam = true
			break
		}
	}
	e.pattern = parts
	if hasParam {
		r.dynamic = append(r.dynamic, e)
	} else {
		r.exact[pattern] = e
	}
}

type routeMatch struct {
	entry  *routeEntry
	params map[string]string
}

func (r *appRouter) match(rawPath string) *routeMatch {
	if e, ok := r.exact[rawPath]; ok {
		return &routeMatch{entry: e}
	}
	if !strings.HasPrefix(rawPath, "/") {
		return nil
	}
	rest := strings.TrimPrefix(rawPath, "/")
	parts := strings.Split(rest, "/")
	var best *routeMatch
	bestScore := -1
	for _, e := range r.dynamic {
		if e.wildcard {
			prefix := "/" + strings.Join(e.pattern, "/") + "/"
			if !strings.HasPrefix(rawPath, prefix) {
				continue
			}
			val := strings.TrimPrefix(rawPath, prefix)
			score := len(e.pattern)*100 + 1
			if score > bestScore {
				bestScore = score
				best = &routeMatch{entry: e, params: map[string]string{"path": decodePathParam(val)}}
			}
			continue
		}
		if len(parts) != len(e.pattern) {
			continue
		}
		params := map[string]string{}
		ok := true
		score := 0
		for i, pp := range e.pattern {
			if strings.HasPrefix(pp, ":") {
				if parts[i] == "" {
					ok = false
					break
				}
				params[pp[1:]] = decodePathParam(parts[i])
				score += 1
			} else {
				if pp != parts[i] {
					ok = false
					break
				}
				score += 10
			}
		}
		if ok && score > bestScore {
			bestScore = score
			best = &routeMatch{entry: e, params: params}
		}
	}
	return best
}

func decodePathParam(s string) string {
	u, err := url.PathUnescape(s)
	if err != nil {
		return s
	}
	return u
}

func (rt *appRouter) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	rawPath := r.URL.EscapedPath()
	m := rt.match(rawPath)
	if m == nil {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	for k, v := range m.params {
		r.SetPathValue(k, v)
	}
	method := r.Method
	if method == http.MethodHead {
		if h, ok := m.entry.methods[http.MethodGet]; ok {
			h(w, r)
			return
		}
	}
	if h, ok := m.entry.methods[method]; ok {
		h(w, r)
		return
	}
	w.Header().Set("Allow", m.entry.allow)
	w.WriteHeader(http.StatusMethodNotAllowed)
}

func newRouter(s *server) http.Handler {
	r := &appRouter{exact: map[string]*routeEntry{}}
	addSingle := func(pattern, method, allow string, h http.HandlerFunc) {
		e := makeRouteEntry(allow)
		e.methods[method] = h
		r.add(pattern, e)
	}
	addPair := func(pattern, m1, allow1 string, h1 http.HandlerFunc, m2, allow2, allowCombined string, h2 http.HandlerFunc) {
		e := makeRouteEntry(allowCombined)
		e.methods[m1] = h1
		e.methods[m2] = h2
		r.add(pattern, e)
	}
	addSingle("/api/auth/register", "POST", "POST", s.handleRegister)
	addSingle("/api/auth/github", "GET", "GET,HEAD", s.handleGithubAuthRedirect)
	addSingle("/api/auth/github/callback", "GET", "GET,HEAD", s.handleGithubAuthCallback)
	addSingle("/api/workflows/:id/push-github", "POST", "POST", s.handlePushWorkflowGithub)
	addSingle("/api/auth/login", "POST", "POST", s.handleLogin)
	addSingle("/api/auth/logout", "POST", "POST", s.handleLogout)
	addSingle("/api/auth/me", "GET", "GET,HEAD", s.handleMe)
	addSingle("/api/auth/setup-status", "GET", "GET,HEAD", s.handleSetupStatus)
	addSingle("/api/auth/setup", "POST", "POST", s.handleSetup)
	addSingle("/api/dashboard", "GET", "GET,HEAD", s.handleDashboard)
	addPair("/api/workflows", "GET", "GET,HEAD", s.handleListWorkflows, "POST", "POST", "GET,HEAD,POST", s.handleCreateWorkflow)
	addPair("/api/workflows/:id", "PUT", "PUT", s.handleUpdateWorkflow, "DELETE", "DELETE", "PUT,DELETE", s.handleDeleteWorkflow)
	addSingle("/api/workflows/:id/run", "POST", "POST", s.handleExecuteWorkflow)
	addSingle("/api/nodes/test", "POST", "POST", s.handleTestSingleNode)
	addSingle("/api/ai/generate-workflow", "POST", "POST", s.handleGenerateWorkflowAi)
	addSingle("/api/workflows/:id/executions", "GET", "GET,HEAD", s.handleListExecutions)
	addSingle("/api/executions/:id/replay", "POST", "POST", s.handleReplayExecution)
	addSingle("/api/executions/live-logs", "GET", "GET,HEAD", s.handleLatestLiveLogs)
	addSingle("/api/executions", "GET", "GET,HEAD", s.handleListAllExecutions)
	addPair("/api/credentials", "GET", "GET,HEAD", s.handleListCredentials, "POST", "POST", "GET,HEAD,POST", s.handleCreateCredential)
	addSingle("/api/credentials/:id", "DELETE", "DELETE", s.handleDeleteCredential)
	addSingle("/api/bug-report", "POST", "POST", s.handleSubmitBugReport)
	addSingle("/api/hooks/*path", "POST", "POST", s.handleCustomHookTrigger)
	addSingle("/webhook/:id", "POST", "POST", s.handleWebhookTrigger)
	return r
}

func resetPasswordInDB(db *sql.DB, email, password string) (bool, error) {
	res, err := db.Exec("UPDATE users SET password_hash = ? WHERE email = ?", hashPassword(password, newSimpleUUID()), email)
	if err != nil {
		return false, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return false, nil
	}
	_, _ = db.Exec("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = ?)", email)
	return true, nil
}

func resetPasswordCLI(args []string) {
	if len(args) < 2 {
		fmt.Fprintln(os.Stderr, "Penggunaan: noctflow-backend --reset-password <email> <password_baru>")
		os.Exit(2)
	}
	email := strings.ToLower(strings.TrimSpace(args[0]))
	password := args[1]
	if email == "" || !strings.Contains(email, "@") {
		fmt.Fprintln(os.Stderr, "Email tidak valid")
		os.Exit(2)
	}
	if len(password) < 8 {
		fmt.Fprintln(os.Stderr, "Password minimal 8 karakter")
		os.Exit(2)
	}
	db := initDB()
	defer db.Close()
	ok, err := resetPasswordInDB(db, email, password)
	if err != nil {
		fmt.Fprintln(os.Stderr, "Gagal reset password")
		os.Exit(1)
	}
	if !ok {
		fmt.Fprintln(os.Stderr, "User dengan email tersebut tidak ditemukan")
		os.Exit(1)
	}
	fmt.Printf("Password untuk %s berhasil direset\n", email)
}

func main() {
	if len(os.Args) > 1 && os.Args[1] == "--reset-password" {
		resetPasswordCLI(os.Args[2:])
		return
	}
	_ = encryptionKeyBytes()
	db := initDB()
	s := &server{
		db:         db,
		liveLogs:   newLiveLogsStore(),
		rateLimits: newRateLimiter(),
	}
	origins := parseAllowedOrigins()
	handler := corsMiddleware(securityHeadersMiddleware(newRouter(s)), origins)
	s.startScheduler()

	if noAuthEnabled() {
		fmt.Println("PERINGATAN: NO_AUTH=true aktif. Autentikasi dilewati untuk request dari localhost menggunakan akun admin default. Hanya untuk development, jangan dipakai di produksi.")
	}
	addr := "0.0.0.0:3000"
	fmt.Printf("NoctFlow jalan di http://%s\n", addr)
	httpServer := &http.Server{
		Addr:    addr,
		Handler: handler,
	}
	if err := httpServer.ListenAndServe(); err != nil {
		panic(err)
	}
}
