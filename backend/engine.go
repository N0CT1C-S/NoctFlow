package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

type NodeItem struct {
	ID       string `json:"id"`
	NodeType string `json:"type"`
	Data     any    `json:"data" serde:"default"`
}

type EdgeItem struct {
	Source       string  `json:"source"`
	Target       string  `json:"target"`
	SourceHandle *string `json:"source_handle" serde:"default"`
}

type NodeLog struct {
	NodeID   string `json:"node_id"`
	NodeType string `json:"node_type"`
	Status   string `json:"status"`
	Output   string `json:"output"`
}

func valueToStr(v any) string {
	switch x := v.(type) {
	case string:
		return x
	case nil:
		return ""
	default:
		return jsonToString(v)
	}
}

func jsonToString(v any) string {
	b, err := marshalJSON(v)
	if err != nil {
		return ""
	}
	return string(b)
}

func lookupPath(ctx any, path string) (any, bool) {
	cur := ctx
	for _, part := range strings.Split(path, ".") {
		if part == "" {
			continue
		}
		switch c := cur.(type) {
		case map[string]any:
			v, ok := c[part]
			if !ok {
				return nil, false
			}
			cur = v
		case []any:
			idx, err := strconv.ParseUint(part, 10, 64)
			if err != nil || idx >= uint64(len(c)) {
				return nil, false
			}
			cur = c[idx]
		default:
			return nil, false
		}
	}
	return cur, true
}

const maxOutputChars = 4000
const maxBodyBytes = 1_048_576

func truncateOutput(s string) string {
	if utf8.RuneCountInString(s) <= maxOutputChars {
		return s
	}
	runes := []rune(s)
	return string(runes[:maxOutputChars]) + fmt.Sprintf("\n... [terpotong, >%d karakter]", maxOutputChars)
}

func isTokenChar(b byte) bool {
	return (b >= 'a' && b <= 'z') || (b >= 'A' && b <= 'Z') || (b >= '0' && b <= '9') || b == '_' || b == '-' || b == '.' || b == ':'
}

func redactPatternPrefix(input, prefix string) string {
	var out strings.Builder
	out.Grow(len(input))
	rest := input
	for {
		idx := strings.Index(rest, prefix)
		if idx < 0 {
			break
		}
		out.WriteString(rest[:idx])
		out.WriteString(prefix)
		after := rest[idx+len(prefix):]
		tokenLen := 0
		for tokenLen < len(after) && isTokenChar(after[tokenLen]) {
			tokenLen++
		}
		if tokenLen >= 6 {
			out.WriteString("[REDACTED]")
			rest = after[tokenLen:]
		} else {
			rest = after
		}
	}
	out.WriteString(rest)
	return out.String()
}

func redactSecrets(input string, env map[string]string) string {
	out := input
	for _, secret := range env {
		trimmed := strings.TrimSpace(secret)
		if len(trimmed) >= 4 {
			out = strings.ReplaceAll(out, trimmed, "[REDACTED]")
		}
	}
	out = redactPatternPrefix(out, "Bearer ")
	out = redactPatternPrefix(out, "sk-")
	out = redactPatternPrefix(out, "ghp_")
	out = redactPatternPrefix(out, "github_pat_")
	out = redactPatternPrefix(out, "bot")
	return out
}

func isPrivateIP(addr netip.Addr) bool {
	if addr.Is4() {
		b := addr.As4()
		isZero := b[0] == 0 && b[1] == 0 && b[2] == 0 && b[3] == 0
		isBroadcast := b[0] == 255 && b[1] == 255 && b[2] == 255 && b[3] == 255
		return b[0] == 127 ||
			b[0] == 10 ||
			(b[0] == 172 && b[1] >= 16 && b[1] <= 31) ||
			(b[0] == 192 && b[1] == 168) ||
			(b[0] == 169 && b[1] == 254) ||
			isZero ||
			(b[0] >= 224 && b[0] <= 239) ||
			isBroadcast ||
			(b[0] == 169 && b[1] == 254 && b[2] == 169 && b[3] == 254) ||
			(b[0] == 100 && b[1] >= 64 && b[1] <= 127)
	}
	if addr.Is6() {
		b := addr.As16()
		seg0 := uint16(b[0])<<8 | uint16(b[1])
		isZero := true
		for _, x := range b {
			if x != 0 {
				isZero = false
				break
			}
		}
		isLoop := true
		for i := 0; i < 15; i++ {
			if b[i] != 0 {
				isLoop = false
				break
			}
		}
		if b[15] != 1 {
			isLoop = false
		}
		return isLoop || isZero || (seg0&0xfe00) == 0xfc00 || (seg0&0xffc0) == 0xfe80
	}
	return false
}

func envTruthy(name string) bool {
	v, ok := os.LookupEnv(name)
	return ok && (v == "true" || v == "1" || v == "TRUE")
}

func allowLocalRequests() bool {
	return envTruthy("ALLOW_LOCAL_REQUESTS")
}

func parseIPv4Number(s string) (uint64, bool) {
	if s == "" {
		return 0, true
	}
	radix := 10
	if len(s) >= 2 && s[0] == '0' && (s[1] == 'x' || s[1] == 'X') {
		radix = 16
		s = s[2:]
		if s == "" {
			return 0, true
		}
	} else if len(s) >= 2 && s[0] == '0' {
		radix = 8
		s = s[1:]
	}
	if s == "" {
		return 0, true
	}
	v, err := strconv.ParseUint(s, radix, 64)
	if err != nil {
		return 0, false
	}
	return v, true
}

func parseWhatwgIPv4(host string) (string, bool, bool) {
	if host == "" {
		return "", false, false
	}
	parts := strings.Split(host, ".")
	if parts[len(parts)-1] == "" {
		return "", false, false
	}
	if _, ok := parseIPv4Number(parts[len(parts)-1]); !ok {
		return "", false, false
	}
	if len(parts) > 4 {
		return "", true, false
	}
	nums := make([]uint64, len(parts))
	for i, p := range parts {
		n, ok := parseIPv4Number(p)
		if !ok {
			return "", true, false
		}
		nums[i] = n
	}
	for i := 0; i < len(nums)-1; i++ {
		if nums[i] > 255 {
			return "", true, false
		}
	}
	maxLast := uint64(1) << (8 * (5 - len(nums)))
	if nums[len(nums)-1] >= maxLast {
		return "", true, false
	}
	var ipv4 uint64
	for i := 0; i < len(nums)-1; i++ {
		ipv4 += nums[i] << (8 * (3 - i))
	}
	ipv4 += nums[len(nums)-1]
	a := byte(ipv4 >> 24)
	b := byte(ipv4 >> 16)
	c := byte(ipv4 >> 8)
	d := byte(ipv4)
	return fmt.Sprintf("%d.%d.%d.%d", a, b, c, d), true, true
}

func validateSafeURL(rawURL string) (string, error) {
	trimmed := strings.TrimSpace(rawURL)
	u, err := url.Parse(trimmed)
	if err != nil || u.Scheme == "" {
		return "", errors.New("URL tidak valid")
	}
	scheme := strings.ToLower(u.Scheme)
	if scheme != "http" && scheme != "https" {
		return "", errors.New("Hanya protokol http/https yang diizinkan")
	}
	if u.Host == "" {
		return "", errors.New("URL tidak valid")
	}
	u.Scheme = scheme

	host := u.Hostname()
	lower := strings.ToLower(host)
	port := u.Port()

	if strings.Contains(lower, ":") {
	} else {
		if ip, isAttempt, ok := parseWhatwgIPv4(lower); isAttempt {
			if !ok {
				return "", errors.New("URL tidak valid")
			}
			lower = ip
			if port != "" {
				u.Host = net.JoinHostPort(ip, port)
			} else {
				u.Host = ip
			}
		} else {
			if port != "" {
				u.Host = net.JoinHostPort(lower, port)
			} else {
				u.Host = lower
			}
		}
	}

	normalized := u.String()
	if allowLocalRequests() {
		return normalized, nil
	}
	if lower == "localhost" ||
		strings.HasSuffix(lower, ".localhost") ||
		lower == "0.0.0.0" ||
		lower == "169.254.169.254" ||
		lower == "metadata.google.internal" {
		return "", errors.New("Akses ke host lokal/metadata diblokir demi keamanan")
	}
	trimmedHost := strings.Trim(lower, "[]")
	if addr, err := netip.ParseAddr(trimmedHost); err == nil {
		if isPrivateIP(addr) {
			return "", errors.New("Akses ke IP privat/lokal diblokir demi keamanan")
		}
	}
	return normalized, nil
}

func readBodyLimited(resp *http.Response) (string, error) {
	if resp.ContentLength > maxBodyBytes {
		return "", errors.New("Ukuran respons melebihi batas maksimum 1 MB")
	}
	limited := io.LimitReader(resp.Body, maxBodyBytes+1)
	buf, err := io.ReadAll(limited)
	if err != nil {
		return "", err
	}
	if len(buf) > maxBodyBytes {
		return "", errors.New("Ukuran respons melebihi batas maksimum 1 MB")
	}
	return strings.ToValidUTF8(string(buf), "\uFFFD"), nil
}

func shellNodeEnabled() bool {
	return envTruthy("ENABLE_SHELL_NODE")
}

func renderTemplate(tpl string, ctx any, env map[string]string) string {
	effective := ctx
	if s, ok := ctx.(string); ok {
		if parsed, err := decodeValueBytes([]byte(s)); err == nil {
			effective = parsed
		}
	}

	out := strings.ReplaceAll(tpl, "{{input}}", valueToStr(ctx))
	var result strings.Builder
	result.Grow(len(out))
	rest := out
	for {
		start := strings.Index(rest, "{{")
		if start < 0 {
			break
		}
		result.WriteString(rest[:start])
		afterStart := rest[start+2:]
		end := strings.Index(afterStart, "}}")
		if end < 0 {
			result.WriteString(rest[start:])
			rest = ""
			break
		}
		exprRaw := afterStart[:end]
		expr := strings.TrimSpace(exprRaw)
		if strings.HasPrefix(expr, "$env.") {
			key := strings.TrimSpace(strings.TrimPrefix(expr, "$env."))
			if val, ok := env[key]; ok {
				result.WriteString(val)
			}
		} else if strings.HasPrefix(expr, "$json.") {
			path := strings.TrimSpace(strings.TrimPrefix(expr, "$json."))
			if found, ok := lookupPath(effective, path); ok {
				result.WriteString(valueToStr(found))
			}
		} else if expr == "$json" {
			result.WriteString(valueToStr(effective))
		} else {
			result.WriteString("{{")
			result.WriteString(exprRaw)
			result.WriteString("}}")
		}
		rest = afterStart[end+2:]
	}
	result.WriteString(rest)
	return result.String()
}

func conditionActualString(ctx any) string {
	if s, ok := ctx.(string); ok {
		return s
	}
	return jsonToString(ctx)
}

func evalCondition(op string, expected string, ctx any) bool {
	actual := conditionActualString(ctx)
	switch op {
	case "equals":
		return strings.TrimSpace(actual) == strings.TrimSpace(expected)
	case "not_contains":
		return !strings.Contains(actual, expected)
	case "not_empty":
		trimmed := strings.TrimSpace(actual)
		return trimmed != "" && trimmed != "null"
	default:
		return strings.Contains(actual, expected)
	}
}

func newEngineHTTPClient(timeout time.Duration) *http.Client {
	tr := http.DefaultTransport.(*http.Transport).Clone()
	tr.DisableCompression = true
	return &http.Client{Timeout: timeout, Transport: tr}
}

func newRequestWithContext(ctx context.Context, method, rawURL string, body io.Reader) (*http.Request, error) {
	req, err := http.NewRequestWithContext(ctx, method, rawURL, body)
	if err != nil {
		return nil, err
	}
	req.Header["User-Agent"] = []string{}
	return req, nil
}

var errRequestTimeout = errors.New("request timeout")

func sendWithTimeout(client *http.Client, req *http.Request, timeout time.Duration) (*http.Response, context.CancelFunc, error) {
	ctx, cancel := context.WithTimeout(req.Context(), timeout)
	resp, err := client.Do(req.WithContext(ctx))
	if err != nil {
		cancel()
		if ctx.Err() == context.DeadlineExceeded {
			return nil, nil, errRequestTimeout
		}
		return nil, nil, err
	}
	return resp, cancel, nil
}

func callChatCompletions(
	client *http.Client,
	baseURL string,
	model string,
	apiKey string,
	systemPrompt string,
	userPrompt string,
	timeoutSecs uint64,
	maxTokens uint64,
) (string, error) {
	base := strings.TrimRight(strings.TrimSpace(baseURL), "/")
	if base == "" {
		return "", errors.New("base_url tidak boleh kosong")
	}
	if strings.TrimSpace(model) == "" {
		return "", errors.New("model tidak boleh kosong")
	}
	if strings.TrimSpace(userPrompt) == "" {
		return "", errors.New("prompt tidak boleh kosong")
	}

	endpoint := base + "/chat/completions"
	safeURL, err := validateSafeURL(endpoint)
	if err != nil {
		return "", err
	}

	messages := make([]any, 0, 2)
	if strings.TrimSpace(systemPrompt) != "" {
		messages = append(messages, map[string]any{"role": "system", "content": strings.TrimSpace(systemPrompt)})
	}
	messages = append(messages, map[string]any{"role": "user", "content": userPrompt})

	payload := map[string]any{
		"model":      strings.TrimSpace(model),
		"messages":   messages,
		"max_tokens": maxTokens,
	}
	bodyBytes, err := marshalJSON(payload)
	if err != nil {
		return "", err
	}
	req, err := newRequestWithContext(context.Background(), http.MethodPost, safeURL, bytes.NewReader(bodyBytes))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	if strings.TrimSpace(apiKey) != "" {
		req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(apiKey))
	}

	clamped := timeoutSecs
	if clamped < 1 {
		clamped = 1
	}
	if clamped > 30 {
		clamped = 30
	}
	resp, cancel, err := sendWithTimeout(client, req, time.Duration(clamped)*time.Second)
	if err != nil {
		if errors.Is(err, errRequestTimeout) {
			return "", fmt.Errorf("AI timeout (%d detik)", clamped)
		}
		return "", err
	}
	defer cancel()
	status := resp.StatusCode
	text, err := readBodyLimited(resp)
	if err != nil {
		return "", err
	}
	if status < 200 || status > 299 {
		msg := text
		if p, e := decodeValueBytes([]byte(text)); e == nil {
			if m, ok := p.(map[string]any); ok {
				if em, ok := m["error"].(map[string]any); ok {
					if s, ok := em["message"].(string); ok && strings.TrimSpace(s) != "" {
						msg = s
					}
				} else if s, ok := m["message"].(string); ok && strings.TrimSpace(s) != "" {
					msg = s
				}
			}
		}
		return "", errors.New(truncateOutput(fmt.Sprintf("AI HTTP %d: %s", status, msg)))
	}
	parsed, err := decodeValueBytes([]byte(text))
	if err != nil {
		return "", fmt.Errorf("Respons AI bukan JSON valid: %v", err)
	}
	root, ok := parsed.(map[string]any)
	if !ok {
		return "", errors.New("Respons AI tidak memiliki choices[0].message.content")
	}
	choices, ok := root["choices"].([]any)
	if !ok || len(choices) == 0 {
		return "", errors.New("Respons AI tidak memiliki choices[0].message.content")
	}
	first, ok := choices[0].(map[string]any)
	if !ok {
		return "", errors.New("Respons AI tidak memiliki choices[0].message.content")
	}
	msg, ok := first["message"].(map[string]any)
	if !ok {
		return "", errors.New("Respons AI tidak memiliki choices[0].message.content")
	}
	content, ok := msg["content"].(string)
	if !ok {
		return "", errors.New("Respons AI tidak memiliki choices[0].message.content")
	}
	return truncateOutput(content), nil
}

func asString(v any) (string, bool) {
	s, ok := v.(string)
	return s, ok
}

func asUint64(v any) (uint64, bool) {
	switch x := v.(type) {
	case json.Number:
		s := string(x)
		if s == "" || strings.ContainsAny(s, ".eE+-") {
			if strings.HasPrefix(s, "+") {
				u, err := strconv.ParseUint(s[1:], 10, 64)
				return u, err == nil
			}
			return 0, false
		}
		u, err := strconv.ParseUint(s, 10, 64)
		return u, err == nil
	case float64:
		if x < 0 || x != float64(uint64(x)) {
			return 0, false
		}
		return uint64(x), true
	case int:
		if x < 0 {
			return 0, false
		}
		return uint64(x), true
	case uint64:
		return x, true
	case int64:
		if x < 0 {
			return 0, false
		}
		return uint64(x), true
	default:
		return 0, false
	}
}

func asBool(v any) (bool, bool) {
	b, ok := v.(bool)
	return b, ok
}

func dataObject(node *NodeItem) map[string]any {
	if m, ok := node.Data.(map[string]any); ok {
		return m
	}
	return map[string]any{}
}

func clampU64(v, min, max uint64) uint64 {
	if v < min {
		return min
	}
	if v > max {
		return max
	}
	return v
}

func executeNode(node *NodeItem, contextValue any, client *http.Client, env map[string]string) (any, error) {
	data := dataObject(node)

	maxRetries := uint64(0)
	if v, ok := asUint64(data["retries"]); ok {
		maxRetries = v
		if maxRetries > 5 {
			maxRetries = 5
		}
	}
	retryDelayMs := uint64(1000)
	if v, ok := asUint64(data["retry_delay_ms"]); ok {
		retryDelayMs = v
		if retryDelayMs > 10000 {
			retryDelayMs = 10000
		}
	}

	var attempt uint64
	for {
		stepRes, stepErr := executeNodeOnce(node, data, contextValue, client, env)
		if stepErr == nil || attempt >= maxRetries {
			return stepRes, stepErr
		}
		attempt++
		time.Sleep(time.Duration(retryDelayMs) * time.Millisecond)
	}
}

func executeNodeOnce(node *NodeItem, data map[string]any, contextValue any, client *http.Client, env map[string]string) (any, error) {
	switch node.NodeType {
	case "webhook", "trigger":
		return cloneValue(contextValue), nil

	case "ai_agent":
		rawBase := "https://api.openai.com/v1"
		if s, ok := asString(data["base_url"]); ok {
			rawBase = s
		}
		baseURL := renderTemplate(rawBase, contextValue, env)
		rawModel := "gpt-4o-mini"
		if s, ok := asString(data["model"]); ok {
			rawModel = s
		}
		model := renderTemplate(rawModel, contextValue, env)
		rawKey := ""
		if s, ok := asString(data["api_key"]); ok {
			rawKey = s
		}
		apiKey := renderTemplate(rawKey, contextValue, env)
		rawSys := ""
		if s, ok := asString(data["system_prompt"]); ok {
			rawSys = s
		}
		systemPrompt := renderTemplate(rawSys, contextValue, env)
		rawPrompt := ""
		if s, ok := asString(data["prompt"]); ok {
			rawPrompt = s
		}
		prompt := renderTemplate(rawPrompt, contextValue, env)
		timeoutSecs := uint64(30)
		if v, ok := asUint64(data["timeout_secs"]); ok {
			timeoutSecs = v
		}
		timeoutSecs = clampU64(timeoutSecs, 1, 30)
		maxTokens := uint64(512)
		if v, ok := asUint64(data["max_tokens"]); ok {
			maxTokens = v
		}
		maxTokens = clampU64(maxTokens, 1, 4096)

		content, err := callChatCompletions(client, baseURL, model, apiKey, systemPrompt, prompt, timeoutSecs, maxTokens)
		if err != nil {
			return nil, err
		}
		return map[string]any{"content": content, "model": model}, nil

	case "notify":
		timeoutSecs := uint64(15)
		if v, ok := asUint64(data["timeout_secs"]); ok {
			timeoutSecs = v
		}
		timeoutSecs = clampU64(timeoutSecs, 1, 60)
		provider := "discord"
		if s, ok := asString(data["provider"]); ok {
			provider = strings.ToLower(s)
		}
		rawMessage := ""
		if s, ok := asString(data["message"]); ok {
			rawMessage = s
		}
		message := renderTemplate(rawMessage, contextValue, env)
		if strings.TrimSpace(message) == "" {
			return nil, errors.New("Pesan notifikasi tidak boleh kosong")
		}
		if provider == "telegram" {
			rawToken := ""
			if s, ok := asString(data["bot_token"]); ok {
				rawToken = s
			}
			rawChat := ""
			if s, ok := asString(data["chat_id"]); ok {
				rawChat = s
			}
			botToken := renderTemplate(rawToken, contextValue, env)
			chatID := renderTemplate(rawChat, contextValue, env)
			if strings.TrimSpace(botToken) == "" || strings.TrimSpace(chatID) == "" {
				return nil, errors.New("Bot token dan chat_id Telegram wajib diisi")
			}
			tgURL := fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", strings.TrimSpace(botToken))
			payloadBytes, _ := marshalJSON(map[string]any{"chat_id": strings.TrimSpace(chatID), "text": message})
			req, err := newRequestWithContext(context.Background(), http.MethodPost, tgURL, bytes.NewReader(payloadBytes))
			if err != nil {
				return nil, err
			}
			req.Header.Set("Content-Type", "application/json")
			resp, cancel, err := sendWithTimeout(client, req, time.Duration(timeoutSecs)*time.Second)
			if err != nil {
				if errors.Is(err, errRequestTimeout) {
					return nil, fmt.Errorf("Telegram timeout (%d detik)", timeoutSecs)
				}
				return nil, err
			}
			status := resp.StatusCode
			bodyText, _ := readBodyLimited(resp)
			cancel()
			text := truncateOutput(bodyText)
			if status >= 200 && status <= 299 {
				if v, err := decodeValueBytes([]byte(text)); err == nil {
					return v, nil
				}
				return text, nil
			}
			return nil, fmt.Errorf("Telegram %d: %s", status, text)
		}

		rawURL := ""
		if s, ok := asString(data["webhook_url"]); ok {
			rawURL = s
		}
		webhookURL := renderTemplate(rawURL, contextValue, env)
		if strings.TrimSpace(webhookURL) == "" {
			return nil, errors.New("Webhook URL Discord wajib diisi")
		}
		if _, err := validateSafeURL(webhookURL); err != nil {
			return nil, err
		}
		payloadBytes, _ := marshalJSON(map[string]any{"content": message})
		req, err := newRequestWithContext(context.Background(), http.MethodPost, strings.TrimSpace(webhookURL), bytes.NewReader(payloadBytes))
		if err != nil {
			return nil, err
		}
		req.Header.Set("Content-Type", "application/json")
		resp, cancel, err := sendWithTimeout(client, req, time.Duration(timeoutSecs)*time.Second)
		if err != nil {
			if errors.Is(err, errRequestTimeout) {
				return nil, fmt.Errorf("Discord timeout (%d detik)", timeoutSecs)
			}
			return nil, err
		}
		status := resp.StatusCode
		bodyText, _ := readBodyLimited(resp)
		cancel()
		text := truncateOutput(bodyText)
		if status >= 200 && status <= 299 {
			return map[string]any{"ok": true, "provider": "discord", "status": status}, nil
		}
		return nil, fmt.Errorf("Discord %d: %s", status, text)

	case "wait":
		secs := uint64(1)
		if v, ok := asUint64(data["seconds"]); ok {
			secs = v
		}
		if secs > 60 {
			secs = 60
		}
		time.Sleep(time.Duration(secs) * time.Second)
		return cloneValue(contextValue), nil

	case "set":
		rawJSON := "{}"
		if s, ok := asString(data["json"]); ok {
			rawJSON = s
		}
		rendered := renderTemplate(rawJSON, contextValue, env)
		parsed, err := decodeValueBytes([]byte(rendered))
		if err != nil {
			return nil, fmt.Errorf("JSON Set tidak valid: %v", err)
		}
		if patch, ok := parsed.(map[string]any); ok {
			base := make(map[string]any)
			if cur, ok := contextValue.(map[string]any); ok {
				for k, v := range cur {
					base[k] = cloneValue(v)
				}
			}
			for k, v := range patch {
				base[k] = v
			}
			return base, nil
		}
		return parsed, nil

	case "http_request":
		timeoutSecs := uint64(15)
		if v, ok := asUint64(data["timeout_secs"]); ok {
			timeoutSecs = v
		}
		timeoutSecs = clampU64(timeoutSecs, 1, 60)
		rawURL := ""
		if s, ok := asString(data["url"]); ok {
			rawURL = s
		}
		reqURL := renderTemplate(rawURL, contextValue, env)
		if strings.TrimSpace(reqURL) == "" {
			return nil, errors.New("URL tidak boleh kosong")
		}
		if _, err := validateSafeURL(reqURL); err != nil {
			return nil, err
		}
		method := "GET"
		if s, ok := asString(data["method"]); ok {
			method = strings.ToUpper(s)
		}
		var req *http.Request
		var err error
		switch method {
		case "POST":
			body := ""
			if s, ok := asString(data["body"]); ok {
				body = s
			}
			req, err = newRequestWithContext(context.Background(), http.MethodPost, reqURL, strings.NewReader(renderTemplate(body, contextValue, env)))
		case "PUT":
			body := ""
			if s, ok := asString(data["body"]); ok {
				body = s
			}
			req, err = newRequestWithContext(context.Background(), http.MethodPut, reqURL, strings.NewReader(renderTemplate(body, contextValue, env)))
		case "DELETE":
			req, err = newRequestWithContext(context.Background(), http.MethodDelete, reqURL, nil)
		default:
			req, err = newRequestWithContext(context.Background(), http.MethodGet, reqURL, nil)
		}
		if err != nil {
			return nil, err
		}
		if hdrStr, ok := asString(data["headers"]); ok {
			renderedHdr := renderTemplate(hdrStr, contextValue, env)
			if hmap, err := decodeStringMap(renderedHdr); err == nil {
				for k, v := range hmap {
					if isValidHeaderName(k) && isValidHeaderValue(v) {
						req.Header.Set(k, v)
					}
				}
			}
		}
		resp, cancel, err := sendWithTimeout(client, req, time.Duration(timeoutSecs)*time.Second)
		if err != nil {
			if errors.Is(err, errRequestTimeout) {
				return nil, fmt.Errorf("HTTP timeout (%d detik)", timeoutSecs)
			}
			return nil, err
		}
		status := resp.StatusCode
		bodyText, _ := readBodyLimited(resp)
		cancel()
		text := truncateOutput(bodyText)
		if status >= 200 && status <= 299 {
			if v, err := decodeValueBytes([]byte(text)); err == nil {
				return v, nil
			}
			return text, nil
		}
		return nil, fmt.Errorf("HTTP %d: %s", status, text)

	case "shell":
		timeoutSecs := uint64(30)
		if v, ok := asUint64(data["timeout_secs"]); ok {
			timeoutSecs = v
		}
		timeoutSecs = clampU64(timeoutSecs, 1, 60)
		rawCmd := ""
		if s, ok := asString(data["command"]); ok {
			rawCmd = s
		}
		cmdStr := renderTemplate(rawCmd, contextValue, env)
		lower := strings.ToLower(cmdStr)
		blocked := []string{
			"rm -rf /",
			"rm -fr /",
			"mkfs",
			"shutdown",
			"reboot",
			"poweroff",
			"halt",
			":(){",
			"dd if=",
		}
		if !shellNodeEnabled() {
			return nil, errors.New("Shell node dinonaktifkan. Set ENABLE_SHELL_NODE=true untuk mengaktifkan di mode lokal/self-hosted.")
		}
		if strings.TrimSpace(cmdStr) == "" {
			return nil, errors.New("Command tidak boleh kosong")
		}
		for _, b := range blocked {
			if strings.Contains(lower, b) {
				return nil, errors.New("Command diblokir demi keamanan")
			}
		}
		ctx, cancel := context.WithTimeout(context.Background(), time.Duration(timeoutSecs)*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, "sh", "-c", cmdStr)
		cmd.Env = []string{}
		for _, key := range []string{"PATH", "HOME", "LANG", "TERM"} {
			if val, ok := os.LookupEnv(key); ok {
				cmd.Env = append(cmd.Env, key+"="+val)
			}
		}
		var stdoutBuf, stderrBuf bytes.Buffer
		cmd.Stdout = &stdoutBuf
		cmd.Stderr = &stderrBuf
		err := cmd.Run()
		if ctx.Err() == context.DeadlineExceeded {
			return nil, fmt.Errorf("Command timeout (%d detik)", timeoutSecs)
		}
		if err != nil {
			if _, ok := err.(*exec.ExitError); !ok {
				return nil, err
			}
		}
		stdout := truncateOutput(strings.TrimSpace(strings.ToValidUTF8(stdoutBuf.String(), "\uFFFD")))
		stderr := truncateOutput(strings.TrimSpace(strings.ToValidUTF8(stderrBuf.String(), "\uFFFD")))
		if err == nil {
			return stdout, nil
		}
		return nil, errors.New(truncateOutput(strings.TrimSpace(stdout + " " + stderr)))

	default:
		return cloneValue(contextValue), nil
	}
}

func decodeStringMap(s string) (map[string]string, error) {
	var out map[string]string
	if err := decodeBytesTyped([]byte(s), &out, true, false); err != nil {
		return nil, err
	}
	if out == nil {
		return nil, errors.New("not an object")
	}
	return out, nil
}

func isValidHeaderName(s string) bool {
	if s == "" {
		return false
	}
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' {
			continue
		}
		switch c {
		case '!', '#', '$', '%', '&', '\'', '*', '+', '-', '.', '^', '_', '`', '|', '~':
			continue
		}
		return false
	}
	return true
}

func isValidHeaderValue(s string) bool {
	for i := 0; i < len(s); i++ {
		c := s[i]
		if c == '\r' || c == '\n' || c == 0 {
			return false
		}
		if c < 0x20 && c != '\t' {
			return false
		}
		if c == 0x7f {
			return false
		}
	}
	return true
}

func cloneValue(v any) any {
	switch x := v.(type) {
	case map[string]any:
		m := make(map[string]any, len(x))
		for k, val := range x {
			m[k] = cloneValue(val)
		}
		return m
	case []any:
		arr := make([]any, len(x))
		for i, val := range x {
			arr[i] = cloneValue(val)
		}
		return arr
	default:
		return v
	}
}

func runSingleNode(node NodeItem, input any, env map[string]string) NodeLog {
	if node.NodeType == "condition" {
		data := dataObject(&node)
		op := "contains"
		if s, ok := asString(data["operator"]); ok {
			op = s
		}
		val := ""
		if s, ok := asString(data["value"]); ok {
			val = s
		}
		resolvedVal := renderTemplate(val, input, env)
		matched := evalCondition(op, resolvedVal, input)
		status := "false"
		if matched {
			status = "true"
		}
		return NodeLog{
			NodeID:   node.ID,
			NodeType: node.NodeType,
			Status:   status,
			Output:   truncateOutput(jsonToString(input)),
		}
	}

	client := newEngineHTTPClient(60 * time.Second)
	out, err := executeNode(&node, input, client, env)
	if err != nil {
		return NodeLog{
			NodeID:   node.ID,
			NodeType: node.NodeType,
			Status:   "error",
			Output:   redactSecrets(truncateOutput(err.Error()), env),
		}
	}
	return NodeLog{
		NodeID:   node.ID,
		NodeType: node.NodeType,
		Status:   "ok",
		Output:   redactSecrets(truncateOutput(jsonToString(out)), env),
	}
}

func parseNodes(nodesJSON string) ([]NodeItem, error) {
	var nodes []NodeItem
	if err := decodeBytesTyped([]byte(nodesJSON), &nodes, true, false); err != nil {
		return nil, err
	}
	if nodes == nil {
		return nil, errors.New("invalid type: null, expected a sequence")
	}
	return nodes, nil
}

func parseEdges(edgesJSON string) []EdgeItem {
	var edges []EdgeItem
	if err := decodeBytesTyped([]byte(edgesJSON), &edges, true, false); err != nil || edges == nil {
		return []EdgeItem{}
	}
	return edges
}

type queueItem struct {
	nodeID  string
	context any
}

func runWorkflow(nodesJSON, edgesJSON string, input any, env map[string]string) (string, []NodeLog) {
	nodes, err := parseNodes(nodesJSON)
	if err != nil {
		return "failed", []NodeLog{{
			NodeID:   "engine",
			NodeType: "engine",
			Status:   "error",
			Output:   fmt.Sprintf("Format nodes_json tidak valid: %v", err),
		}}
	}
	edges := parseEdges(edgesJSON)
	nodeMap := make(map[string]NodeItem, len(nodes))
	for _, n := range nodes {
		nodeMap[n.ID] = n
	}

	queue := make([]queueItem, 0)
	for _, n := range nodes {
		if n.NodeType == "trigger" || n.NodeType == "webhook" {
			queue = append(queue, queueItem{nodeID: n.ID, context: cloneValue(input)})
		}
	}
	if len(queue) == 0 && len(nodes) > 0 {
		queue = append(queue, queueItem{nodeID: nodes[0].ID, context: cloneValue(input)})
	}

	client := newEngineHTTPClient(60 * time.Second)
	logs := make([]NodeLog, 0)
	steps := 0
	hadUnhandledError := false

	for len(queue) > 0 {
		item := queue[0]
		queue = queue[1:]
		nodeID := item.nodeID
		contextValue := item.context
		steps++
		if steps > 100 {
			logs = append(logs, NodeLog{
				NodeID:   nodeID,
				NodeType: "engine",
				Status:   "error",
				Output:   "Batas maksimum 100 langkah terlampaui",
			})
			return "failed", logs
		}

		node, ok := nodeMap[nodeID]
		if !ok {
			continue
		}
		data := dataObject(&node)

		if node.NodeType == "condition" {
			op := "contains"
			if s, ok := asString(data["operator"]); ok {
				op = s
			}
			val := ""
			if s, ok := asString(data["value"]); ok {
				val = s
			}
			resolvedVal := renderTemplate(val, contextValue, env)
			matched := evalCondition(op, resolvedVal, contextValue)
			branch := "false"
			if matched {
				branch = "true"
			}
			logs = append(logs, NodeLog{
				NodeID:   node.ID,
				NodeType: node.NodeType,
				Status:   branch,
				Output:   truncateOutput(jsonToString(contextValue)),
			})
			for _, edge := range edges {
				if edge.Source != node.ID {
					continue
				}
				h := "true"
				if edge.SourceHandle != nil {
					h = *edge.SourceHandle
				}
				if h == branch {
					queue = append(queue, queueItem{nodeID: edge.Target, context: cloneValue(contextValue)})
				}
			}
			continue
		}

		continueOnFail := false
		if b, ok := asBool(data["continue_on_fail"]); ok {
			continueOnFail = b
		}
		out, execErr := executeNode(&node, contextValue, client, env)
		if execErr == nil {
			logs = append(logs, NodeLog{
				NodeID:   node.ID,
				NodeType: node.NodeType,
				Status:   "ok",
				Output:   redactSecrets(truncateOutput(jsonToString(out)), env),
			})
			for _, edge := range edges {
				if edge.Source == node.ID && (edge.SourceHandle == nil || *edge.SourceHandle != "error") {
					queue = append(queue, queueItem{nodeID: edge.Target, context: cloneValue(out)})
				}
			}
			continue
		}

		truncatedErr := redactSecrets(truncateOutput(execErr.Error()), env)
		logs = append(logs, NodeLog{
			NodeID:   node.ID,
			NodeType: node.NodeType,
			Status:   "error",
			Output:   truncatedErr,
		})
		hasErrorEdges := false
		for _, edge := range edges {
			if edge.Source == node.ID && edge.SourceHandle != nil && *edge.SourceHandle == "error" {
				hasErrorEdges = true
				break
			}
		}
		if hasErrorEdges {
			errCtx := map[string]any{
				"error":     truncatedErr,
				"node_id":   node.ID,
				"node_type": node.NodeType,
				"input":     cloneValue(contextValue),
			}
			for _, edge := range edges {
				if edge.Source == node.ID && edge.SourceHandle != nil && *edge.SourceHandle == "error" {
					queue = append(queue, queueItem{nodeID: edge.Target, context: cloneValue(errCtx)})
				}
			}
		} else if continueOnFail {
			errCtx := map[string]any{"error": truncatedErr}
			for _, edge := range edges {
				if edge.Source == node.ID && (edge.SourceHandle == nil || *edge.SourceHandle != "error") {
					queue = append(queue, queueItem{nodeID: edge.Target, context: cloneValue(errCtx)})
				}
			}
		} else {
			hadUnhandledError = true
			break
		}
	}

	if hadUnhandledError {
		return "failed", logs
	}
	return "success", logs
}
