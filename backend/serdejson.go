package main

import (
	"encoding/json"
	"fmt"
	"math"
	"reflect"
	"strconv"
	"strings"
	"unicode/utf8"
)

const (
	jsonCatSyntax = iota
	jsonCatData
	jsonCatEOF
)

const (
	jeEofList             = "EOF while parsing a list"
	jeEofObject           = "EOF while parsing an object"
	jeEofString           = "EOF while parsing a string"
	jeEofValue            = "EOF while parsing a value"
	jeExpectedColon       = "expected `:`"
	jeExpectedListComma   = "expected `,` or `]`"
	jeExpectedObjectComma = "expected `,` or `}`"
	jeExpectedSomeIdent   = "expected ident"
	jeExpectedSomeValue   = "expected value"
	jeExpectedDoubleQuote = "expected `\"`"
	jeInvalidEscape       = "invalid escape"
	jeInvalidNumber       = "invalid number"
	jeNumberOutOfRange    = "number out of range"
	jeInvalidUnicode      = "invalid unicode code point"
	jeControlChar         = "control character (\\u0000-\\u001F) found while parsing a string"
	jeKeyMustBeString     = "key must be a string"
	jeLoneSurrogate       = "lone leading surrogate in hex escape"
	jeTrailingComma       = "trailing comma"
	jeTrailingCharacters  = "trailing characters"
	jeUnexpectedHexEnd    = "unexpected end of hex escape"
	jeRecursionLimit      = "recursion limit exceeded"
)

type jsonError struct {
	code     string
	line     int
	col      int
	category int
	path     string
}

func (e *jsonError) Error() string {
	var base string
	if e.line == 0 {
		base = e.code
	} else {
		base = fmt.Sprintf("%s at line %d column %d", e.code, e.line, e.col)
	}
	if e.path != "" {
		return e.path + ": " + base
	}
	return base
}

func newJSONDataError(msg string) *jsonError {
	return &jsonError{code: msg, category: jsonCatData}
}

func newJSONSyntax(code string, line, col int) *jsonError {
	cat := jsonCatSyntax
	switch code {
	case jeEofList, jeEofObject, jeEofString, jeEofValue:
		cat = jsonCatEOF
	}
	return &jsonError{code: code, line: line, col: col, category: cat}
}

func formatSerdeFloat(f float64) string {
	return formatSerdeFloatBits(f, 64)
}

func formatSerdeFloatBits(f float64, bits int) string {
	if math.IsNaN(f) {
		return "NaN"
	}
	if math.IsInf(f, 1) {
		return "inf"
	}
	if math.IsInf(f, -1) {
		return "-inf"
	}
	neg := math.Signbit(f)
	af := math.Abs(f)
	s := strconv.FormatFloat(af, 'e', -1, bits)
	epos := strings.IndexByte(s, 'e')
	mant := s[:epos]
	exp, _ := strconv.Atoi(s[epos+1:])
	digits := strings.Replace(mant, ".", "", 1)
	digits = strings.TrimRight(digits, "0")
	if digits == "" {
		digits = "0"
	}
	length := len(digits)
	decimalExp := exp
	var out string
	if decimalExp >= -5 && decimalExp <= 15 {
		if length-1 <= decimalExp {
			out = digits + strings.Repeat("0", decimalExp-length+1) + ".0"
		} else if decimalExp >= 0 {
			out = digits[:decimalExp+1] + "." + digits[decimalExp+1:]
		} else {
			out = "0." + strings.Repeat("0", -decimalExp-1) + digits
		}
	} else {
		if length > 1 {
			out = digits[:1] + "." + digits[1:]
		} else {
			out = digits
		}
		if decimalExp >= 0 {
			out += "e+" + strconv.Itoa(decimalExp)
		} else {
			out += "e-" + strconv.Itoa(-decimalExp)
		}
	}
	if neg {
		return "-" + out
	}
	return out
}

var pow10Table [309]float64

func init() {
	for i := range pow10Table {
		v, _ := strconv.ParseFloat("1e"+strconv.Itoa(i), 64)
		pow10Table[i] = v
	}
}

type parserNumber struct {
	kind byte
	u    uint64
	i    int64
	f    float64
}

func (n parserNumber) value() any {
	switch n.kind {
	case 'u':
		return json.Number(strconv.FormatUint(n.u, 10))
	case 'i':
		return json.Number(strconv.FormatInt(n.i, 10))
	default:
		return json.Number(formatSerdeFloat(n.f))
	}
}

func (n parserNumber) unexpectedString() string {
	switch n.kind {
	case 'u':
		return fmt.Sprintf("integer `%d`", n.u)
	case 'i':
		return fmt.Sprintf("integer `%d`", n.i)
	default:
		return fmt.Sprintf("floating point `%s`", formatSerdeFloat(n.f))
	}
}

func (n parserNumber) invalidType(expected string) *jsonError {
	return newJSONDataError("invalid type: " + n.unexpectedString() + ", expected " + expected)
}

func (n parserNumber) invalidValue(expected string) *jsonError {
	return newJSONDataError("invalid value: " + n.unexpectedString() + ", expected " + expected)
}

type sparser struct {
	data      []byte
	idx       int
	remaining int
}

func newParser(data []byte) *sparser {
	return &sparser{data: data, remaining: 128}
}

func (p *sparser) positionOfIndex(i int) (int, int) {
	if i < 0 {
		i = 0
	}
	if i > len(p.data) {
		i = len(p.data)
	}
	line := 1
	start := 0
	for j := 0; j < i; j++ {
		if p.data[j] == '\n' {
			line++
			start = j + 1
		}
	}
	return line, i - start
}

func (p *sparser) errorAtCurrent(code string) *jsonError {
	line, col := p.positionOfIndex(p.idx)
	return newJSONSyntax(code, line, col)
}

func (p *sparser) errorAt(i int, code string) *jsonError {
	line, col := p.positionOfIndex(i)
	return newJSONSyntax(code, line, col)
}

func (p *sparser) peekError(code string) *jsonError {
	i := p.idx + 1
	if i > len(p.data) {
		i = len(p.data)
	}
	return p.errorAt(i, code)
}

func (p *sparser) peek() (byte, bool) {
	if p.idx < len(p.data) {
		return p.data[p.idx], true
	}
	return 0, false
}

func (p *sparser) peekOrNull() byte {
	if p.idx < len(p.data) {
		return p.data[p.idx]
	}
	return 0
}

func (p *sparser) next() (byte, bool) {
	if p.idx < len(p.data) {
		c := p.data[p.idx]
		p.idx++
		return c, true
	}
	return 0, false
}

func (p *sparser) nextCharOrNull() byte {
	c, _ := p.next()
	return c
}

func (p *sparser) eatChar() {
	p.idx++
}

func (p *sparser) parseWhitespace() (byte, bool) {
	for {
		c, ok := p.peek()
		if !ok {
			return 0, false
		}
		switch c {
		case ' ', '\n', '\t', '\r':
			p.eatChar()
		default:
			return c, true
		}
	}
}

func (p *sparser) parseIdent(ident string) error {
	for i := 0; i < len(ident); i++ {
		c, ok := p.next()
		if !ok {
			return p.errorAtCurrent(jeEofValue)
		}
		if c != ident[i] {
			return p.errorAtCurrent(jeExpectedSomeIdent)
		}
	}
	return nil
}

func (p *sparser) parseObjectColon() error {
	c, ok := p.parseWhitespace()
	if !ok {
		return p.peekError(jeEofObject)
	}
	if c == ':' {
		p.eatChar()
		return nil
	}
	return p.peekError(jeExpectedColon)
}

func (p *sparser) endSeq() error {
	c, ok := p.parseWhitespace()
	if !ok {
		return p.peekError(jeEofList)
	}
	switch c {
	case ']':
		p.eatChar()
		return nil
	case ',':
		p.eatChar()
		c2, ok2 := p.parseWhitespace()
		if ok2 && c2 == ']' {
			return p.peekError(jeTrailingComma)
		}
		return p.peekError(jeTrailingCharacters)
	default:
		return p.peekError(jeTrailingCharacters)
	}
}

func (p *sparser) endMap() error {
	c, ok := p.parseWhitespace()
	if !ok {
		return p.peekError(jeEofObject)
	}
	switch c {
	case '}':
		p.eatChar()
		return nil
	case ',':
		return p.peekError(jeTrailingComma)
	default:
		return p.peekError(jeTrailingCharacters)
	}
}

func isHexDigit(c byte) bool {
	return c >= '0' && c <= '9' || c >= 'a' && c <= 'f' || c >= 'A' && c <= 'F'
}

func hexVal(c byte) uint16 {
	switch {
	case c >= '0' && c <= '9':
		return uint16(c - '0')
	case c >= 'a' && c <= 'f':
		return uint16(c-'a') + 10
	default:
		return uint16(c-'A') + 10
	}
}

func (p *sparser) decodeHexEscape() (uint16, error) {
	if len(p.data)-p.idx >= 4 {
		a, b, c, d := p.data[p.idx], p.data[p.idx+1], p.data[p.idx+2], p.data[p.idx+3]
		p.idx += 4
		if !isHexDigit(a) || !isHexDigit(b) || !isHexDigit(c) || !isHexDigit(d) {
			return 0, p.errorAtCurrent(jeInvalidEscape)
		}
		return (hexVal(a) << 12) | (hexVal(b) << 8) | (hexVal(c) << 4) | hexVal(d), nil
	}
	p.idx = len(p.data)
	return 0, p.errorAtCurrent(jeEofString)
}

func appendWTF8(buf *[]byte, n uint32) {
	if n < 0x80 {
		*buf = append(*buf, byte(n))
		return
	}
	if n < 0x800 {
		*buf = append(*buf, byte(0xC0|(n>>6)), byte(0x80|(n&0x3F)))
		return
	}
	if n < 0x10000 {
		*buf = append(*buf, byte(0xE0|(n>>12)), byte(0x80|((n>>6)&0x3F)), byte(0x80|(n&0x3F)))
		return
	}
	*buf = append(*buf, byte(0xF0|(n>>18)), byte(0x80|((n>>12)&0x3F)), byte(0x80|((n>>6)&0x3F)), byte(0x80|(n&0x3F)))
}

func (p *sparser) parseUnicodeEscape(validate bool, out *[]byte) error {
	n, err := p.decodeHexEscape()
	if err != nil {
		return err
	}
	if validate && n >= 0xDC00 && n <= 0xDFFF {
		return p.errorAtCurrent(jeLoneSurrogate)
	}
	for {
		if n < 0xD800 || n > 0xDBFF {
			appendWTF8(out, uint32(n))
			return nil
		}
		n1 := n
		c, ok := p.peek()
		if !ok {
			return p.errorAtCurrent(jeEofString)
		}
		if c == '\\' {
			p.eatChar()
		} else {
			if validate {
				p.eatChar()
				return p.errorAtCurrent(jeUnexpectedHexEnd)
			}
			appendWTF8(out, uint32(n1))
			return nil
		}
		c, ok = p.peek()
		if !ok {
			return p.errorAtCurrent(jeEofString)
		}
		if c == 'u' {
			p.eatChar()
		} else {
			if validate {
				p.eatChar()
				return p.errorAtCurrent(jeUnexpectedHexEnd)
			}
			appendWTF8(out, uint32(n1))
			return p.parseEscape(validate, out)
		}
		n2, err := p.decodeHexEscape()
		if err != nil {
			return err
		}
		if n2 < 0xDC00 || n2 > 0xDFFF {
			if validate {
				return p.errorAtCurrent(jeLoneSurrogate)
			}
			appendWTF8(out, uint32(n1))
			n = n2
			continue
		}
		cp := ((uint32(n1-0xD800) << 10) | uint32(n2-0xDC00)) + 0x10000
		appendWTF8(out, cp)
		return nil
	}
}

func (p *sparser) parseEscape(validate bool, out *[]byte) error {
	c, ok := p.next()
	if !ok {
		return p.errorAtCurrent(jeEofString)
	}
	switch c {
	case '"':
		*out = append(*out, '"')
	case '\\':
		*out = append(*out, '\\')
	case '/':
		*out = append(*out, '/')
	case 'b':
		*out = append(*out, '\b')
	case 'f':
		*out = append(*out, '\f')
	case 'n':
		*out = append(*out, '\n')
	case 'r':
		*out = append(*out, '\r')
	case 't':
		*out = append(*out, '\t')
	case 'u':
		return p.parseUnicodeEscape(validate, out)
	default:
		return p.errorAtCurrent(jeInvalidEscape)
	}
	return nil
}

func (p *sparser) ignoreEscape() error {
	c, ok := p.next()
	if !ok {
		return p.errorAtCurrent(jeEofString)
	}
	switch c {
	case '"', '\\', '/', 'b', 'f', 'n', 'r', 't':
		return nil
	case 'u':
		_, err := p.decodeHexEscape()
		return err
	default:
		return p.errorAtCurrent(jeInvalidEscape)
	}
}

func firstInvalidUTF8(b []byte) int {
	for i := 0; i < len(b); {
		r, size := utf8.DecodeRune(b[i:])
		if r == utf8.RuneError && size == 1 {
			return i
		}
		i += size
	}
	return -1
}

func (p *sparser) validateStringBytes(b []byte) *jsonError {
	bad := firstInvalidUTF8(b)
	if bad < 0 {
		return nil
	}
	line, col := p.positionOfIndex(p.idx)
	col -= len(b) - bad
	if col < 0 {
		col = 0
	}
	return newJSONSyntax(jeInvalidUnicode, line, col)
}

func (p *sparser) parseStr() (string, error) {
	var out []byte
	escaped := false
	start := p.idx
	for {
		for p.idx < len(p.data) {
			c := p.data[p.idx]
			if c == '"' || c == '\\' || c < 0x20 {
				break
			}
			p.idx++
		}
		if p.idx == len(p.data) {
			return "", p.errorAtCurrent(jeEofString)
		}
		c := p.data[p.idx]
		if c == '"' {
			if !escaped {
				raw := p.data[start:p.idx]
				p.idx++
				if err := p.validateStringBytes(raw); err != nil {
					return "", err
				}
				return string(raw), nil
			}
			out = append(out, p.data[start:p.idx]...)
			p.idx++
			if err := p.validateStringBytes(out); err != nil {
				return "", err
			}
			return string(out), nil
		}
		if c == '\\' {
			out = append(out, p.data[start:p.idx]...)
			escaped = true
			p.idx++
			if err := p.parseEscape(true, &out); err != nil {
				return "", err
			}
			start = p.idx
			continue
		}
		p.idx++
		return "", p.errorAtCurrent(jeControlChar)
	}
}

func (p *sparser) ignoreStr() error {
	for {
		for p.idx < len(p.data) {
			c := p.data[p.idx]
			if c == '"' || c == '\\' || c < 0x20 {
				break
			}
			p.idx++
		}
		if p.idx == len(p.data) {
			return p.errorAtCurrent(jeEofString)
		}
		c := p.data[p.idx]
		if c == '"' {
			p.idx++
			return nil
		}
		if c == '\\' {
			p.idx++
			if err := p.ignoreEscape(); err != nil {
				return err
			}
			continue
		}
		return p.errorAtCurrent(jeControlChar)
	}
}

func u64Overflow(a, digit uint64) bool {
	const max = ^uint64(0)
	return a >= max/10 && (a > max/10 || digit > max%10)
}

func i32Overflow(a, digit int64) bool {
	const max = int64(math.MaxInt32)
	return a >= max/10 && (a > max/10 || digit > max%10)
}

func (p *sparser) f64FromParts(positive bool, significand uint64, exponent int32) (float64, error) {
	f := float64(significand)
	exp := int64(exponent)
	for {
		abs := exp
		if abs < 0 {
			abs = -abs
		}
		if abs < int64(len(pow10Table)) {
			pow := pow10Table[abs]
			if exp >= 0 {
				f *= pow
				if math.IsInf(f, 0) {
					return 0, p.errorAtCurrent(jeNumberOutOfRange)
				}
			} else {
				f /= pow
			}
			break
		}
		if f == 0 {
			break
		}
		if exp >= 0 {
			return 0, p.errorAtCurrent(jeNumberOutOfRange)
		}
		f /= 1e308
		exp += 308
	}
	if !positive {
		f = -f
	}
	return f, nil
}

func (p *sparser) parseExponentOverflow(positive, zeroSignificand, positiveExp bool) (float64, error) {
	if !zeroSignificand && positiveExp {
		return 0, p.errorAtCurrent(jeNumberOutOfRange)
	}
	for {
		c, ok := p.peek()
		if !ok || c < '0' || c > '9' {
			break
		}
		p.eatChar()
	}
	if positive {
		return 0.0, nil
	}
	return math.Copysign(0, -1), nil
}

func (p *sparser) parseExponent(positive bool, significand uint64, startingExp int32) (float64, error) {
	p.eatChar()
	positiveExp := true
	c := p.peekOrNull()
	if c == '+' {
		p.eatChar()
	} else if c == '-' {
		p.eatChar()
		positiveExp = false
	}
	next, ok := p.next()
	if !ok {
		return 0, p.errorAtCurrent(jeEofValue)
	}
	if next < '0' || next > '9' {
		return 0, p.errorAtCurrent(jeInvalidNumber)
	}
	exp := int64(next - '0')
	for {
		c := p.peekOrNull()
		if c < '0' || c > '9' {
			break
		}
		p.eatChar()
		digit := int64(c - '0')
		if i32Overflow(exp, digit) {
			zeroSig := significand == 0
			return p.parseExponentOverflow(positive, zeroSig, positiveExp)
		}
		exp = exp*10 + digit
	}
	var finalExp int64
	if positiveExp {
		finalExp = int64(startingExp) + exp
		if finalExp > math.MaxInt32 {
			finalExp = math.MaxInt32
		}
	} else {
		finalExp = int64(startingExp) - exp
		if finalExp < math.MinInt32 {
			finalExp = math.MinInt32
		}
	}
	return p.f64FromParts(positive, significand, int32(finalExp))
}

func (p *sparser) parseDecimalOverflow(positive bool, significand uint64, exponent int32) (float64, error) {
	for {
		c := p.peekOrNull()
		if c < '0' || c > '9' {
			break
		}
		p.eatChar()
	}
	c := p.peekOrNull()
	if c == 'e' || c == 'E' {
		return p.parseExponent(positive, significand, exponent)
	}
	return p.f64FromParts(positive, significand, exponent)
}

func (p *sparser) parseDecimal(positive bool, significand uint64, exponentBefore int32) (float64, error) {
	p.eatChar()
	var exponentAfter int32 = 0
	for {
		c := p.peekOrNull()
		if c < '0' || c > '9' {
			break
		}
		digit := uint64(c - '0')
		if u64Overflow(significand, digit) {
			exponent := exponentBefore + exponentAfter
			return p.parseDecimalOverflow(positive, significand, exponent)
		}
		p.eatChar()
		significand = significand*10 + digit
		exponentAfter--
	}
	if exponentAfter == 0 {
		if _, ok := p.peek(); ok {
			return 0, p.peekError(jeInvalidNumber)
		}
		return 0, p.peekError(jeEofValue)
	}
	exponent := exponentBefore + exponentAfter
	c := p.peekOrNull()
	if c == 'e' || c == 'E' {
		return p.parseExponent(positive, significand, exponent)
	}
	return p.f64FromParts(positive, significand, exponent)
}

func (p *sparser) parseLongInteger(positive bool, significand uint64) (float64, error) {
	var exponent int32 = 0
	for {
		c := p.peekOrNull()
		switch {
		case c >= '0' && c <= '9':
			p.eatChar()
			exponent++
		case c == '.':
			return p.parseDecimal(positive, significand, exponent)
		case c == 'e' || c == 'E':
			return p.parseExponent(positive, significand, exponent)
		default:
			return p.f64FromParts(positive, significand, exponent)
		}
	}
}

func (p *sparser) parseNumber(positive bool, significand uint64) (parserNumber, error) {
	c := p.peekOrNull()
	switch c {
	case '.':
		f, err := p.parseDecimal(positive, significand, 0)
		if err != nil {
			return parserNumber{}, err
		}
		return parserNumber{kind: 'f', f: f}, nil
	case 'e', 'E':
		f, err := p.parseExponent(positive, significand, 0)
		if err != nil {
			return parserNumber{}, err
		}
		return parserNumber{kind: 'f', f: f}, nil
	default:
		if positive {
			return parserNumber{kind: 'u', u: significand}, nil
		}
		neg := -int64(significand)
		if neg >= 0 {
			return parserNumber{kind: 'f', f: -float64(significand)}, nil
		}
		return parserNumber{kind: 'i', i: neg}, nil
	}
}

func (p *sparser) parseInteger(positive bool) (parserNumber, error) {
	next, ok := p.next()
	if !ok {
		return parserNumber{}, p.errorAtCurrent(jeEofValue)
	}
	switch next {
	case '0':
		c := p.peekOrNull()
		if c >= '0' && c <= '9' {
			return parserNumber{}, p.peekError(jeInvalidNumber)
		}
		return p.parseNumber(positive, 0)
	}
	if next >= '1' && next <= '9' {
		significand := uint64(next - '0')
		for {
			c := p.peekOrNull()
			if c < '0' || c > '9' {
				return p.parseNumber(positive, significand)
			}
			digit := uint64(c - '0')
			if u64Overflow(significand, digit) {
				f, err := p.parseLongInteger(positive, significand)
				if err != nil {
					return parserNumber{}, err
				}
				return parserNumber{kind: 'f', f: f}, nil
			}
			p.eatChar()
			significand = significand*10 + digit
		}
	}
	return parserNumber{}, p.errorAtCurrent(jeInvalidNumber)
}

func (p *sparser) parseAnyNumber(positive bool) (parserNumber, error) {
	return p.parseInteger(positive)
}

func (p *sparser) ignoreInteger() error {
	switch p.nextCharOrNull() {
	case '0':
		c := p.peekOrNull()
		if c >= '0' && c <= '9' {
			return p.peekError(jeInvalidNumber)
		}
	case '1', '2', '3', '4', '5', '6', '7', '8', '9':
		for {
			c := p.peekOrNull()
			if c < '0' || c > '9' {
				break
			}
			p.eatChar()
		}
	default:
		return p.errorAtCurrent(jeInvalidNumber)
	}
	c := p.peekOrNull()
	if c == '.' {
		return p.ignoreDecimal()
	}
	if c == 'e' || c == 'E' {
		return p.ignoreExponent()
	}
	return nil
}

func (p *sparser) ignoreDecimal() error {
	p.eatChar()
	atLeastOne := false
	for {
		c := p.peekOrNull()
		if c < '0' || c > '9' {
			break
		}
		p.eatChar()
		atLeastOne = true
	}
	if !atLeastOne {
		return p.peekError(jeInvalidNumber)
	}
	c := p.peekOrNull()
	if c == 'e' || c == 'E' {
		return p.ignoreExponent()
	}
	return nil
}

func (p *sparser) ignoreExponent() error {
	p.eatChar()
	c := p.peekOrNull()
	if c == '+' || c == '-' {
		p.eatChar()
	}
	c = p.nextCharOrNull()
	if c < '0' || c > '9' {
		return p.errorAtCurrent(jeInvalidNumber)
	}
	for {
		c := p.peekOrNull()
		if c < '0' || c > '9' {
			break
		}
		p.eatChar()
	}
	return nil
}

func (p *sparser) ignoreValue() error {
	var scratch []byte
	var enclosingVal byte
	hasEnclosing := false
	for {
		peek, ok := p.parseWhitespace()
		if !ok {
			return p.peekError(jeEofValue)
		}
		var frameByte byte
		hasFrame := false
		switch peek {
		case 'n':
			p.eatChar()
			if err := p.parseIdent("ull"); err != nil {
				return err
			}
		case 't':
			p.eatChar()
			if err := p.parseIdent("rue"); err != nil {
				return err
			}
		case 'f':
			p.eatChar()
			if err := p.parseIdent("alse"); err != nil {
				return err
			}
		case '-':
			p.eatChar()
			if err := p.ignoreInteger(); err != nil {
				return err
			}
		case '0', '1', '2', '3', '4', '5', '6', '7', '8', '9':
			if err := p.ignoreInteger(); err != nil {
				return err
			}
		case '"':
			p.eatChar()
			if err := p.ignoreStr(); err != nil {
				return err
			}
		case '[', '{':
			if hasEnclosing {
				scratch = append(scratch, enclosingVal)
				hasEnclosing = false
			}
			frameByte = peek
			hasFrame = true
			p.eatChar()
		default:
			return p.peekError(jeExpectedSomeValue)
		}
		var acceptComma bool
		if hasFrame {
			acceptComma = false
		} else if hasEnclosing {
			frameByte = enclosingVal
			hasEnclosing = false
			acceptComma = true
		} else {
			return nil
		}
		for {
			peek2, ok := p.parseWhitespace()
			if !ok {
				if frameByte == '[' {
					return p.peekError(jeEofList)
				}
				return p.peekError(jeEofObject)
			}
			if peek2 == ',' && acceptComma {
				p.eatChar()
				break
			} else if peek2 == ']' && frameByte == '[' {
			} else if peek2 == '}' && frameByte == '{' {
			} else {
				if acceptComma {
					if frameByte == '[' {
						return p.peekError(jeExpectedListComma)
					}
					return p.peekError(jeExpectedObjectComma)
				}
				break
			}
			p.eatChar()
			if len(scratch) == 0 {
				return nil
			}
			frameByte = scratch[len(scratch)-1]
			scratch = scratch[:len(scratch)-1]
			acceptComma = true
		}
		if frameByte == '{' {
			peek2, ok := p.parseWhitespace()
			if !ok {
				return p.peekError(jeEofObject)
			}
			if peek2 == '"' {
				p.eatChar()
			} else {
				return p.peekError(jeKeyMustBeString)
			}
			if err := p.ignoreStr(); err != nil {
				return err
			}
			peek2, ok = p.parseWhitespace()
			if !ok {
				return p.peekError(jeEofObject)
			}
			if peek2 == ':' {
				p.eatChar()
			} else {
				return p.peekError(jeExpectedColon)
			}
		}
		enclosingVal = frameByte
		hasEnclosing = true
	}
}

type pathSeg struct {
	kind byte
	key  string
	idx  int
}

func formatJSONPath(segs []pathSeg) string {
	if len(segs) == 0 {
		return ""
	}
	onlyUnknown := true
	for _, s := range segs {
		if s.kind != 'u' {
			onlyUnknown = false
			break
		}
	}
	if onlyUnknown {
		return ""
	}
	var b strings.Builder
	sep := ""
	for _, s := range segs {
		if s.kind == 'i' {
			fmt.Fprintf(&b, "[%d]", s.idx)
		} else {
			b.WriteString(sep)
			if s.kind == 'k' {
				b.WriteString(s.key)
			} else {
				b.WriteByte('?')
			}
		}
		sep = "."
	}
	return b.String()
}

type sdec struct {
	p       *sparser
	track   bool
	path    []pathSeg
	errPath []pathSeg
	pathSet bool
}

func (d *sdec) triggerCurrent() {
	if !d.track || d.pathSet {
		return
	}
	d.errPath = append([]pathSeg(nil), d.path...)
	d.pathSet = true
}

func (d *sdec) triggerWith(segs []pathSeg) {
	if !d.track || d.pathSet {
		return
	}
	d.errPath = append([]pathSeg(nil), segs...)
	d.pathSet = true
}

func (d *sdec) fixPosition(err error) error {
	je, ok := err.(*jsonError)
	if !ok {
		return err
	}
	if je.line != 0 {
		return je
	}
	line, col := d.p.positionOfIndex(d.p.idx)
	return &jsonError{code: je.code, line: line, col: col, category: je.category}
}

func (d *sdec) finishError(err error) error {
	if err == nil {
		return nil
	}
	err = d.fixPosition(err)
	d.triggerCurrent()
	if d.track && d.pathSet {
		if je, ok := err.(*jsonError); ok && je.path == "" {
			p := formatJSONPath(d.errPath)
			if p != "" {
				je.path = p
			}
		}
	}
	return err
}

func (d *sdec) enterRecursion() error {
	d.p.remaining--
	if d.p.remaining == 0 {
		return d.p.peekError(jeRecursionLimit)
	}
	return nil
}

func (d *sdec) peekInvalidType(expected string) error {
	c := d.p.peekOrNull()
	switch c {
	case 'n':
		d.p.eatChar()
		if err := d.p.parseIdent("ull"); err != nil {
			return err
		}
		return newJSONDataError("invalid type: null, expected " + expected)
	case 't':
		d.p.eatChar()
		if err := d.p.parseIdent("rue"); err != nil {
			return err
		}
		return newJSONDataError("invalid type: boolean `true`, expected " + expected)
	case 'f':
		d.p.eatChar()
		if err := d.p.parseIdent("alse"); err != nil {
			return err
		}
		return newJSONDataError("invalid type: boolean `false`, expected " + expected)
	case '-':
		d.p.eatChar()
		pn, err := d.p.parseAnyNumber(false)
		if err != nil {
			return err
		}
		return pn.invalidType(expected)
	case '0', '1', '2', '3', '4', '5', '6', '7', '8', '9':
		pn, err := d.p.parseAnyNumber(true)
		if err != nil {
			return err
		}
		return pn.invalidType(expected)
	case '"':
		d.p.eatChar()
		s, err := d.p.parseStr()
		if err != nil {
			return err
		}
		return newJSONDataError("invalid type: string " + rustDebugString(s) + ", expected " + expected)
	case '[':
		return newJSONDataError("invalid type: sequence, expected " + expected)
	case '{':
		return newJSONDataError("invalid type: map, expected " + expected)
	default:
		return d.p.peekError(jeExpectedSomeValue)
	}
}

func rustDebugString(s string) string {
	var b strings.Builder
	b.WriteByte('"')
	for _, r := range s {
		switch r {
		case '"':
			b.WriteString(`\"`)
		case '\\':
			b.WriteString(`\\`)
		case '\n':
			b.WriteString(`\n`)
		case '\r':
			b.WriteString(`\r`)
		case '\t':
			b.WriteString(`\t`)
		case '\x00':
			b.WriteString(`\0`)
		default:
			if r < 0x20 || r == 0x7f {
				fmt.Fprintf(&b, `\u{%x}`, r)
			} else {
				b.WriteRune(r)
			}
		}
	}
	b.WriteByte('"')
	return b.String()
}

type structFieldInfo struct {
	index      int
	name       string
	hasDefault bool
	isPointer  bool
}

type structInfo struct {
	t      reflect.Type
	name   string
	fields []structFieldInfo
	byName map[string]int
}

var structInfoCache = map[reflect.Type]*structInfo{}

func getStructInfo(t reflect.Type) *structInfo {
	if si, ok := structInfoCache[t]; ok {
		return si
	}
	si := &structInfo{t: t, name: t.Name(), byName: map[string]int{}}
	for i := 0; i < t.NumField(); i++ {
		f := t.Field(i)
		if f.PkgPath != "" {
			continue
		}
		tag := f.Tag.Get("json")
		name := strings.Split(tag, ",")[0]
		if name == "" {
			name = f.Name
		}
		hasDefault := f.Tag.Get("serde") == "default"
		si.fields = append(si.fields, structFieldInfo{
			index:      i,
			name:       name,
			hasDefault: hasDefault,
			isPointer:  f.Type.Kind() == reflect.Ptr,
		})
		si.byName[name] = len(si.fields) - 1
	}
	structInfoCache[t] = si
	return si
}

func (d *sdec) decodeInto(dst reflect.Value) error {
	t := dst.Type()
	if t.Kind() == reflect.Interface && t.NumMethod() == 0 {
		v, err := d.decodeAny()
		if err != nil {
			return err
		}
		if v == nil {
			dst.Set(reflect.Zero(t))
		} else {
			dst.Set(reflect.ValueOf(v))
		}
		return nil
	}
	switch t.Kind() {
	case reflect.String:
		s, err := d.deserializeString()
		if err != nil {
			return err
		}
		dst.SetString(s)
		return nil
	case reflect.Int64:
		v, err := d.deserializeI64()
		if err != nil {
			return err
		}
		dst.SetInt(v)
		return nil
	case reflect.Bool:
		v, err := d.deserializeBool()
		if err != nil {
			return err
		}
		dst.SetBool(v)
		return nil
	case reflect.Ptr:
		ok, err := d.deserializeOption(dst, t.Elem())
		if err != nil {
			return err
		}
		_ = ok
		return nil
	case reflect.Struct:
		si := getStructInfo(t)
		return d.deserializeStruct(dst, si)
	case reflect.Slice:
		return d.deserializeSeq(dst)
	case reflect.Map:
		return d.deserializeStringMap(dst)
	default:
		return newJSONDataError("unsupported target type " + t.String())
	}
}

func (d *sdec) deserializeString() (string, error) {
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofValue)
		d.triggerCurrent()
		return "", err
	}
	if c == '"' {
		d.p.eatChar()
		s, err := d.p.parseStr()
		if err != nil {
			d.triggerCurrent()
			return "", err
		}
		return s, nil
	}
	err := d.peekInvalidType("a string")
	return "", d.finishError(err)
}

func (d *sdec) deserializeI64() (int64, error) {
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofValue)
		d.triggerCurrent()
		return 0, err
	}
	var pn parserNumber
	var err error
	switch {
	case c == '-':
		d.p.eatChar()
		pn, err = d.p.parseAnyNumber(false)
	case c >= '0' && c <= '9':
		pn, err = d.p.parseAnyNumber(true)
	default:
		err = d.peekInvalidType("i64")
	}
	if err != nil {
		return 0, d.finishError(err)
	}
	switch pn.kind {
	case 'u':
		if pn.u > math.MaxInt64 {
			return 0, d.finishError(pn.invalidValue("i64"))
		}
		return int64(pn.u), nil
	case 'i':
		return pn.i, nil
	default:
		return 0, d.finishError(pn.invalidType("i64"))
	}
}

func (d *sdec) deserializeBool() (bool, error) {
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofValue)
		d.triggerCurrent()
		return false, err
	}
	switch c {
	case 't':
		d.p.eatChar()
		if err := d.p.parseIdent("rue"); err != nil {
			d.triggerCurrent()
			return false, err
		}
		return true, nil
	case 'f':
		d.p.eatChar()
		if err := d.p.parseIdent("alse"); err != nil {
			d.triggerCurrent()
			return false, err
		}
		return false, nil
	default:
		err := d.peekInvalidType("a boolean")
		return false, d.finishError(err)
	}
}

func (d *sdec) deserializeOption(dst reflect.Value, elem reflect.Type) (bool, error) {
	c, ok := d.p.parseWhitespace()
	if ok && c == 'n' {
		d.p.eatChar()
		if err := d.p.parseIdent("ull"); err != nil {
			d.triggerCurrent()
			return false, err
		}
		dst.Set(reflect.Zero(dst.Type()))
		return false, nil
	}
	tmp := reflect.New(elem).Elem()
	if err := d.decodeInto(tmp); err != nil {
		return false, err
	}
	dst.Set(tmp.Addr())
	return true, nil
}

func (d *sdec) seqHasNext(first *bool) (bool, error) {
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofList)
		d.triggerCurrent()
		return false, err
	}
	if c == ']' {
		return false, nil
	}
	if *first {
		*first = false
		return true, nil
	}
	if c == ',' {
		d.p.eatChar()
		c2, ok2 := d.p.parseWhitespace()
		if !ok2 {
			err := d.p.peekError(jeEofValue)
			d.triggerCurrent()
			return false, err
		}
		if c2 == ']' {
			err := d.p.peekError(jeTrailingComma)
			d.triggerCurrent()
			return false, err
		}
		return true, nil
	}
	err := d.p.peekError(jeExpectedListComma)
	d.triggerCurrent()
	return false, err
}

func (d *sdec) mapNextKey(first *bool) (string, bool, error) {
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofObject)
		d.triggerMapKeyError()
		return "", false, err
	}
	if c == '}' {
		return "", false, nil
	}
	if *first {
		*first = false
		if c != '"' {
			err := d.p.peekError(jeKeyMustBeString)
			d.triggerMapKeyError()
			return "", false, err
		}
	} else if c == ',' {
		d.p.eatChar()
		c2, ok2 := d.p.parseWhitespace()
		if !ok2 {
			err := d.p.peekError(jeEofValue)
			d.triggerMapKeyError()
			return "", false, err
		}
		if c2 == '}' {
			err := d.p.peekError(jeTrailingComma)
			d.triggerMapKeyError()
			return "", false, err
		}
		if c2 != '"' {
			err := d.p.peekError(jeKeyMustBeString)
			d.triggerMapKeyError()
			return "", false, err
		}
	} else {
		err := d.p.peekError(jeExpectedObjectComma)
		d.triggerMapKeyError()
		return "", false, err
	}
	d.p.eatChar()
	key, err := d.p.parseStr()
	if err != nil {
		d.triggerMapKeyError()
		return "", false, err
	}
	return key, true, nil
}

func (d *sdec) triggerMapKeyError() {
	if !d.track || d.pathSet {
		return
	}
	segs := append([]pathSeg(nil), d.path...)
	segs = append(segs, pathSeg{kind: 'u'})
	d.errPath = segs
	d.pathSet = true
}

func (d *sdec) deserializeStruct(dst reflect.Value, si *structInfo) error {
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofValue)
		d.triggerCurrent()
		return err
	}
	switch c {
	case '[':
		if err := d.enterRecursion(); err != nil {
			d.triggerCurrent()
			return err
		}
		d.p.eatChar()
		seqErr := d.structVisitSeq(dst, si)
		endErr := d.p.endSeq()
		d.p.remaining++
		var err error
		if seqErr != nil {
			err = seqErr
		} else {
			err = endErr
		}
		if err != nil {
			return d.finishError(err)
		}
		return nil
	case '{':
		if err := d.enterRecursion(); err != nil {
			d.triggerCurrent()
			return err
		}
		d.p.eatChar()
		mapErr := d.structVisitMap(dst, si)
		endErr := d.p.endMap()
		d.p.remaining++
		var err error
		if mapErr != nil {
			err = mapErr
		} else {
			err = endErr
		}
		if err != nil {
			return d.finishError(err)
		}
		return nil
	default:
		err := d.peekInvalidType("struct " + si.name)
		return d.finishError(err)
	}
}

func (d *sdec) structVisitSeq(dst reflect.Value, si *structInfo) error {
	first := true
	tmp := reflect.New(si.t).Elem()
	for i, f := range si.fields {
		has, err := d.seqHasNext(&first)
		if err != nil {
			return err
		}
		if !has {
			if f.hasDefault {
				continue
			}
			msg := fmt.Sprintf("invalid length %d, expected struct %s with %d elements", i, si.name, len(si.fields))
			return newJSONDataError(msg)
		}
		d.path = append(d.path, pathSeg{kind: 'i', idx: i})
		err = d.decodeInto(tmp.Field(f.index))
		if err != nil {
			err = d.finishError(err)
			d.path = d.path[:len(d.path)-1]
			return err
		}
		d.path = d.path[:len(d.path)-1]
	}
	dst.Set(tmp)
	return nil
}

func (d *sdec) structVisitMap(dst reflect.Value, si *structInfo) error {
	first := true
	tmp := reflect.New(si.t).Elem()
	seen := make([]bool, len(si.fields))
	for {
		key, hasKey, err := d.mapNextKey(&first)
		if err != nil {
			return err
		}
		if !hasKey {
			break
		}
		fi, known := si.byName[key]
		if known && seen[fi] {
			return newJSONDataError(fmt.Sprintf("duplicate field `%s`", key))
		}
		if err := d.p.parseObjectColon(); err != nil {
			d.triggerCurrent()
			return err
		}
		if known {
			seen[fi] = true
			fld := si.fields[fi]
			d.path = append(d.path, pathSeg{kind: 'k', key: key})
			err = d.decodeInto(tmp.Field(fld.index))
			if err != nil {
				err = d.finishError(err)
				d.path = d.path[:len(d.path)-1]
				return err
			}
			d.path = d.path[:len(d.path)-1]
		} else {
			d.path = append(d.path, pathSeg{kind: 'k', key: key})
			err := d.p.ignoreValue()
			if err != nil {
				err = d.finishError(err)
				d.path = d.path[:len(d.path)-1]
				return err
			}
			d.path = d.path[:len(d.path)-1]
		}
	}
	for i, f := range si.fields {
		if seen[i] {
			continue
		}
		if f.hasDefault || f.isPointer {
			continue
		}
		return newJSONDataError(fmt.Sprintf("missing field `%s`", f.name))
	}
	dst.Set(tmp)
	return nil
}

func (d *sdec) deserializeSeq(dst reflect.Value) error {
	elemType := dst.Type().Elem()
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofValue)
		d.triggerCurrent()
		return err
	}
	if c != '[' {
		err := d.peekInvalidType("a sequence")
		return d.finishError(err)
	}
	if err := d.enterRecursion(); err != nil {
		d.triggerCurrent()
		return err
	}
	d.p.eatChar()
	slice := reflect.MakeSlice(dst.Type(), 0, 0)
	first := true
	var seqErr error
	for {
		has, err := d.seqHasNext(&first)
		if err != nil {
			seqErr = err
			break
		}
		if !has {
			break
		}
		idx := slice.Len()
		elem := reflect.New(elemType).Elem()
		d.path = append(d.path, pathSeg{kind: 'i', idx: idx})
		err = d.decodeInto(elem)
		if err != nil {
			seqErr = d.finishError(err)
			d.path = d.path[:len(d.path)-1]
			break
		}
		d.path = d.path[:len(d.path)-1]
		slice = reflect.Append(slice, elem)
	}
	endErr := d.p.endSeq()
	d.p.remaining++
	if seqErr != nil {
		return d.finishError(seqErr)
	}
	if endErr != nil {
		return d.finishError(endErr)
	}
	dst.Set(slice)
	return nil
}

func (d *sdec) deserializeStringMap(dst reflect.Value) error {
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofValue)
		d.triggerCurrent()
		return err
	}
	if c != '{' {
		err := d.peekInvalidType("a map")
		return d.finishError(err)
	}
	if err := d.enterRecursion(); err != nil {
		d.triggerCurrent()
		return err
	}
	d.p.eatChar()
	first := true
	m := reflect.MakeMap(dst.Type())
	var mapErr error
	for {
		key, hasKey, err := d.mapNextKey(&first)
		if err != nil {
			mapErr = err
			break
		}
		if !hasKey {
			break
		}
		if err := d.p.parseObjectColon(); err != nil {
			d.triggerCurrent()
			mapErr = err
			break
		}
		d.path = append(d.path, pathSeg{kind: 'k', key: key})
		var val string
		val, err = d.deserializeString()
		if err != nil {
			mapErr = d.finishError(err)
			d.path = d.path[:len(d.path)-1]
			break
		}
		d.path = d.path[:len(d.path)-1]
		m.SetMapIndex(reflect.ValueOf(key), reflect.ValueOf(val))
	}
	endErr := d.p.endMap()
	d.p.remaining++
	if mapErr != nil {
		return d.finishError(mapErr)
	}
	if endErr != nil {
		return d.finishError(endErr)
	}
	dst.Set(m)
	return nil
}

func (d *sdec) decodeAny() (any, error) {
	c, ok := d.p.parseWhitespace()
	if !ok {
		err := d.p.peekError(jeEofValue)
		d.triggerCurrent()
		return nil, err
	}
	switch c {
	case 'n':
		d.p.eatChar()
		if err := d.p.parseIdent("ull"); err != nil {
			d.triggerCurrent()
			return nil, err
		}
		return nil, nil
	case 't':
		d.p.eatChar()
		if err := d.p.parseIdent("rue"); err != nil {
			d.triggerCurrent()
			return nil, err
		}
		return true, nil
	case 'f':
		d.p.eatChar()
		if err := d.p.parseIdent("alse"); err != nil {
			d.triggerCurrent()
			return nil, err
		}
		return false, nil
	case '-':
		d.p.eatChar()
		pn, err := d.p.parseAnyNumber(false)
		if err != nil {
			d.triggerCurrent()
			return nil, err
		}
		return pn.value(), nil
	case '0', '1', '2', '3', '4', '5', '6', '7', '8', '9':
		pn, err := d.p.parseAnyNumber(true)
		if err != nil {
			d.triggerCurrent()
			return nil, err
		}
		return pn.value(), nil
	case '"':
		d.p.eatChar()
		s, err := d.p.parseStr()
		if err != nil {
			d.triggerCurrent()
			return nil, err
		}
		return s, nil
	case '[':
		if err := d.enterRecursion(); err != nil {
			d.triggerCurrent()
			return nil, err
		}
		d.p.eatChar()
		arr := make([]any, 0)
		first := true
		var seqErr error
		for {
			has, err := d.seqHasNext(&first)
			if err != nil {
				seqErr = err
				break
			}
			if !has {
				break
			}
			idx := len(arr)
			d.path = append(d.path, pathSeg{kind: 'i', idx: idx})
			val, err := d.decodeAny()
			if err != nil {
				seqErr = d.finishError(err)
				d.path = d.path[:len(d.path)-1]
				break
			}
			d.path = d.path[:len(d.path)-1]
			arr = append(arr, val)
		}
		endErr := d.p.endSeq()
		d.p.remaining++
		if seqErr != nil {
			return nil, d.finishError(seqErr)
		}
		if endErr != nil {
			return nil, d.finishError(endErr)
		}
		return arr, nil
	case '{':
		if err := d.enterRecursion(); err != nil {
			d.triggerCurrent()
			return nil, err
		}
		d.p.eatChar()
		obj := make(map[string]any)
		first := true
		var mapErr error
		for {
			key, hasKey, err := d.mapNextKey(&first)
			if err != nil {
				mapErr = err
				break
			}
			if !hasKey {
				break
			}
			if err := d.p.parseObjectColon(); err != nil {
				d.triggerCurrent()
				mapErr = err
				break
			}
			d.path = append(d.path, pathSeg{kind: 'k', key: key})
			val, err := d.decodeAny()
			if err != nil {
				mapErr = d.finishError(err)
				d.path = d.path[:len(d.path)-1]
				break
			}
			d.path = d.path[:len(d.path)-1]
			obj[key] = val
		}
		endErr := d.p.endMap()
		d.p.remaining++
		if mapErr != nil {
			return nil, d.finishError(mapErr)
		}
		if endErr != nil {
			return nil, d.finishError(endErr)
		}
		return obj, nil
	default:
		err := d.p.peekError(jeExpectedSomeValue)
		d.triggerCurrent()
		return nil, err
	}
}

func decodeBytesTyped(data []byte, target any, withEnd, trackPath bool) error {
	p := newParser(data)
	d := &sdec{p: p, track: trackPath}
	v := reflect.ValueOf(target)
	if v.Kind() != reflect.Ptr || v.IsNil() {
		panic("decodeBytesTyped target must be non-nil pointer")
	}
	err := d.decodeInto(v.Elem())
	if err == nil && withEnd {
		if _, ok := p.parseWhitespace(); ok {
			err = p.peekError(jeTrailingCharacters)
		}
	}
	if err != nil {
		return d.finishError(err)
	}
	return nil
}

func decodeBytesValue(data []byte, withEnd bool) (any, error) {
	p := newParser(data)
	d := &sdec{p: p}
	v, err := d.decodeAny()
	if err == nil && withEnd {
		if _, ok := p.parseWhitespace(); ok {
			err = p.peekError(jeTrailingCharacters)
		}
	}
	if err != nil {
		return nil, d.finishError(err)
	}
	return v, nil
}
