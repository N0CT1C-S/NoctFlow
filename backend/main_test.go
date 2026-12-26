package main

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func newTestServer(t *testing.T) (*server, http.Handler) {
	t.Helper()
	db := openDatabase(filepath.Join(t.TempDir(), "test.db") + "?_pragma=busy_timeout(5000)")
	t.Cleanup(func() { _ = db.Close() })
	s := &server{db: db, liveLogs: newLiveLogsStore(), rateLimits: newRateLimiter()}
	return s, newRouter(s)
}

func doJSON(t *testing.T, h http.Handler, method, path, body string) *httptest.ResponseRecorder {
	t.Helper()
	var r *http.Request
	if body == "" {
		r = httptest.NewRequest(method, path, nil)
	} else {
		r = httptest.NewRequest(method, path, strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestSetupStatusAndSetup(t *testing.T) {
	_, h := newTestServer(t)

	w := doJSON(t, h, http.MethodGet, "/api/auth/setup-status", "")
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"needs_setup":true`) {
		t.Fatalf("status awal: code=%d body=%s", w.Code, w.Body.String())
	}

	w = doJSON(t, h, http.MethodPost, "/api/auth/setup", `{"name":"Admin","email":"admin@example.com","password":"rahasia123"}`)
	if w.Code != http.StatusCreated {
		t.Fatalf("setup: code=%d body=%s", w.Code, w.Body.String())
	}
	if !strings.Contains(w.Body.String(), `"token"`) {
		t.Fatalf("setup token tidak ada: %s", w.Body.String())
	}

	w = doJSON(t, h, http.MethodGet, "/api/auth/setup-status", "")
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"needs_setup":false`) {
		t.Fatalf("status akhir: code=%d body=%s", w.Code, w.Body.String())
	}
}

func TestSetupLockedAfterFirstUser(t *testing.T) {
	_, h := newTestServer(t)

	first := doJSON(t, h, http.MethodPost, "/api/auth/setup", `{"name":"Admin","email":"admin@example.com","password":"rahasia123"}`)
	if first.Code != http.StatusCreated {
		t.Fatalf("setup pertama: code=%d body=%s", first.Code, first.Body.String())
	}

	second := doJSON(t, h, http.MethodPost, "/api/auth/setup", `{"name":"Penyusup","email":"intruder@example.com","password":"rahasia123"}`)
	if second.Code != http.StatusConflict {
		t.Fatalf("setup kedua harus 409: code=%d body=%s", second.Code, second.Body.String())
	}
}

func TestSetupValidation(t *testing.T) {
	_, h := newTestServer(t)
	w := doJSON(t, h, http.MethodPost, "/api/auth/setup", `{"name":"Admin","email":"admin@example.com","password":"pendek"}`)
	if w.Code != http.StatusBadRequest {
		t.Fatalf("password lemah harus 400: code=%d body=%s", w.Code, w.Body.String())
	}
}

func TestLoginAfterSetup(t *testing.T) {
	_, h := newTestServer(t)
	doJSON(t, h, http.MethodPost, "/api/auth/setup", `{"name":"Admin","email":"admin@example.com","password":"rahasia123"}`)

	ok := doJSON(t, h, http.MethodPost, "/api/auth/login", `{"email":"admin@example.com","password":"rahasia123"}`)
	if ok.Code != http.StatusOK || !strings.Contains(ok.Body.String(), `"token"`) {
		t.Fatalf("login valid: code=%d body=%s", ok.Code, ok.Body.String())
	}

	bad := doJSON(t, h, http.MethodPost, "/api/auth/login", `{"email":"admin@example.com","password":"salah"}`)
	if bad.Code != http.StatusUnauthorized {
		t.Fatalf("login salah harus 401: code=%d body=%s", bad.Code, bad.Body.String())
	}
}

func TestForgotResetRemoved(t *testing.T) {
	_, h := newTestServer(t)
	for _, path := range []string{"/api/auth/forgot", "/api/auth/reset"} {
		w := doJSON(t, h, http.MethodPost, path, `{"email":"admin@example.com"}`)
		if w.Code != http.StatusNotFound {
			t.Fatalf("%s harus 404: code=%d", path, w.Code)
		}
	}
}

func TestNoAuthLocalhostBypass(t *testing.T) {
	s, _ := newTestServer(t)
	t.Setenv("NO_AUTH", "true")

	r := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	r.RemoteAddr = "127.0.0.1:5555"
	user, e := s.requireUser(r)
	if e != nil {
		t.Fatalf("bypass localhost gagal: %v", e)
	}
	if user.Email != devAdminEmail {
		t.Fatalf("email admin default salah: %s", user.Email)
	}

	remote := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	remote.RemoteAddr = "203.0.113.7:5555"
	if _, e := s.requireUser(remote); e == nil {
		t.Fatalf("request non-localhost harus ditolak")
	}
}

func TestNoAuthDisabledByDefault(t *testing.T) {
	s, _ := newTestServer(t)
	r := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	r.RemoteAddr = "127.0.0.1:5555"
	if _, e := s.requireUser(r); e == nil {
		t.Fatalf("tanpa NO_AUTH request harus ditolak")
	}
}

func TestPasswordHashVerify(t *testing.T) {
	stored := hashPassword("rahasia123", newSimpleUUID())
	if !verifyPassword("rahasia123", stored) {
		t.Fatalf("password valid harus cocok")
	}
	if verifyPassword("salah", stored) {
		t.Fatalf("password salah tidak boleh cocok")
	}
}

func TestEncryptDecryptSecret(t *testing.T) {
	t.Setenv("ENCRYPTION_KEY", "0123456789abcdef0123456789abcdef")
	enc, e := encryptSecret("token-rahasia")
	if e != nil {
		t.Fatalf("encrypt gagal: %v", e)
	}
	plain, ok := decryptSecret(enc)
	if !ok || plain != "token-rahasia" {
		t.Fatalf("decrypt gagal: ok=%v plain=%s", ok, plain)
	}
}

func TestResetPasswordLocal(t *testing.T) {
	s, h := newTestServer(t)
	doJSON(t, h, http.MethodPost, "/api/auth/setup", `{"name":"Admin","email":"admin@example.com","password":"rahasia123"}`)

	ok, err := resetPasswordInDB(s.db, "admin@example.com", "baru12345")
	if err != nil || !ok {
		t.Fatalf("reset gagal: ok=%v err=%v", ok, err)
	}

	good := doJSON(t, h, http.MethodPost, "/api/auth/login", `{"email":"admin@example.com","password":"baru12345"}`)
	if good.Code != http.StatusOK {
		t.Fatalf("login password baru: code=%d body=%s", good.Code, good.Body.String())
	}

	old := doJSON(t, h, http.MethodPost, "/api/auth/login", `{"email":"admin@example.com","password":"rahasia123"}`)
	if old.Code != http.StatusUnauthorized {
		t.Fatalf("password lama harus invalid: code=%d", old.Code)
	}

	missing, err := resetPasswordInDB(s.db, "nobody@example.com", "baru12345")
	if err != nil || missing {
		t.Fatalf("user tidak ada: missing=%v err=%v", missing, err)
	}
}
