package main

import (
	"encoding/json"
	"errors"
	"io"
	"math"
	"mime"
	"net/http"
	"reflect"
	"sort"
	"strconv"
	"strings"
)

const hexDigitsLower = "0123456789abcdef"

type jsonEncoder struct {
	buf     []byte
	pretty  bool
	inValue int
}

func marshalJSON(v any) ([]byte, error) {
	e := &jsonEncoder{}
	if err := e.encodeValue(reflect.ValueOf(v), 0); err != nil {
		return nil, err
	}
	return e.buf, nil
}

func marshalPrettyJSON(v any) ([]byte, error) {
	e := &jsonEncoder{pretty: true}
	if err := e.encodeValue(reflect.ValueOf(v), 0); err != nil {
		return nil, err
	}
	return e.buf, nil
}

func (e *jsonEncoder) writeIndent(level int) {
	if !e.pretty {
		return
	}
	for i := 0; i < level; i++ {
		e.buf = append(e.buf, ' ', ' ')
	}
}

func (e *jsonEncoder) writeString(s string) {
	e.buf = append(e.buf, '"')
	for i := 0; i < len(s); i++ {
		c := s[i]
		switch {
		case c == '"':
			e.buf = append(e.buf, '\\', '"')
		case c == '\\':
			e.buf = append(e.buf, '\\', '\\')
		case c == '\b':
			e.buf = append(e.buf, '\\', 'b')
		case c == '\t':
			e.buf = append(e.buf, '\\', 't')
		case c == '\n':
			e.buf = append(e.buf, '\\', 'n')
		case c == '\f':
			e.buf = append(e.buf, '\\', 'f')
		case c == '\r':
			e.buf = append(e.buf, '\\', 'r')
		case c < 0x20:
			e.buf = append(e.buf, '\\', 'u', '0', '0', hexDigitsLower[c>>4], hexDigitsLower[c&0xf])
		default:
			e.buf = append(e.buf, c)
		}
	}
	e.buf = append(e.buf, '"')
}

var jsonNumberType = reflect.TypeOf(json.Number(""))

func (e *jsonEncoder) encodeValue(v reflect.Value, level int) error {
	if !v.IsValid() {
		e.buf = append(e.buf, "null"...)
		return nil
	}
	for v.Kind() == reflect.Interface {
		if v.IsNil() {
			e.buf = append(e.buf, "null"...)
			return nil
		}
		v = v.Elem()
	}
	if v.Type() == jsonNumberType {
		e.buf = append(e.buf, v.String()...)
		return nil
	}
	switch v.Kind() {
	case reflect.Ptr:
		if v.IsNil() {
			e.buf = append(e.buf, "null"...)
			return nil
		}
		return e.encodeValue(v.Elem(), level)
	case reflect.Bool:
		if v.Bool() {
			e.buf = append(e.buf, "true"...)
		} else {
			e.buf = append(e.buf, "false"...)
		}
		return nil
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		e.buf = strconv.AppendInt(e.buf, v.Int(), 10)
		return nil
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64, reflect.Uintptr:
		e.buf = strconv.AppendUint(e.buf, v.Uint(), 10)
		return nil
	case reflect.Float32:
		f := v.Float()
		if math.IsNaN(f) || math.IsInf(f, 0) {
			e.buf = append(e.buf, "null"...)
		} else {
			e.buf = append(e.buf, formatSerdeFloatBits(f, 32)...)
		}
		return nil
	case reflect.Float64:
		f := v.Float()
		if math.IsNaN(f) || math.IsInf(f, 0) {
			e.buf = append(e.buf, "null"...)
		} else {
			e.buf = append(e.buf, formatSerdeFloat(f)...)
		}
		return nil
	case reflect.String:
		e.writeString(v.String())
		return nil
	case reflect.Slice:
		if v.IsNil() || v.Len() == 0 {
			e.buf = append(e.buf, '[', ']')
			return nil
		}
		e.buf = append(e.buf, '[')
		for i := 0; i < v.Len(); i++ {
			if i > 0 {
				e.buf = append(e.buf, ',')
			}
			if e.pretty {
				e.buf = append(e.buf, '\n')
				e.writeIndent(level + 1)
			}
			if err := e.encodeValue(v.Index(i), level+1); err != nil {
				return err
			}
		}
		if e.pretty {
			e.buf = append(e.buf, '\n')
			e.writeIndent(level)
		}
		e.buf = append(e.buf, ']')
		return nil
	case reflect.Array:
		if v.Len() == 0 {
			e.buf = append(e.buf, '[', ']')
			return nil
		}
		e.buf = append(e.buf, '[')
		for i := 0; i < v.Len(); i++ {
			if i > 0 {
				e.buf = append(e.buf, ',')
			}
			if e.pretty {
				e.buf = append(e.buf, '\n')
				e.writeIndent(level + 1)
			}
			if err := e.encodeValue(v.Index(i), level+1); err != nil {
				return err
			}
		}
		if e.pretty {
			e.buf = append(e.buf, '\n')
			e.writeIndent(level)
		}
		e.buf = append(e.buf, ']')
		return nil
	case reflect.Map:
		if v.Type().Key().Kind() != reflect.String {
			return errors.New("json: unsupported map key type")
		}
		if v.Len() == 0 {
			e.buf = append(e.buf, '{', '}')
			return nil
		}
		keys := make([]string, 0, v.Len())
		iter := v.MapRange()
		for iter.Next() {
			keys = append(keys, iter.Key().String())
		}
		sort.Strings(keys)
		e.buf = append(e.buf, '{')
		for i, k := range keys {
			if i > 0 {
				e.buf = append(e.buf, ',')
			}
			if e.pretty {
				e.buf = append(e.buf, '\n')
				e.writeIndent(level + 1)
			}
			e.writeString(k)
			if e.pretty {
				e.buf = append(e.buf, ':', ' ')
			} else {
				e.buf = append(e.buf, ':')
			}
			mv := v.MapIndex(reflect.ValueOf(k).Convert(v.Type().Key()))
			e.inValue++
			err := e.encodeValue(mv, level+1)
			e.inValue--
			if err != nil {
				return err
			}
		}
		if e.pretty {
			e.buf = append(e.buf, '\n')
			e.writeIndent(level)
		}
		e.buf = append(e.buf, '}')
		return nil
	case reflect.Struct:
		si := getStructInfo(v.Type())
		if len(si.fields) == 0 {
			e.buf = append(e.buf, '{', '}')
			return nil
		}
		e.buf = append(e.buf, '{')
		first := true
		fields := si.fields
		if e.inValue > 0 {
			fields = append([]structFieldInfo(nil), fields...)
			sort.SliceStable(fields, func(i, j int) bool { return fields[i].name < fields[j].name })
		}
		for _, f := range fields {
			fv := v.Field(f.index)
			if !fv.IsValid() {
				continue
			}
			if !first {
				e.buf = append(e.buf, ',')
			}
			first = false
			if e.pretty {
				e.buf = append(e.buf, '\n')
				e.writeIndent(level + 1)
			}
			e.writeString(f.name)
			if e.pretty {
				e.buf = append(e.buf, ':', ' ')
			} else {
				e.buf = append(e.buf, ':')
			}
			if err := e.encodeValue(fv, level+1); err != nil {
				return err
			}
		}
		if e.pretty {
			e.buf = append(e.buf, '\n')
			e.writeIndent(level)
		}
		e.buf = append(e.buf, '}')
		return nil
	default:
		return errors.New("json: unsupported type: " + v.Type().String())
	}
}

const (
	errKindJSON = iota
	errKindEmpty
	errKindText
)

type apiErr struct {
	status int
	kind   int
	msg    string
}

func (e *apiErr) Error() string { return e.msg }

func jsonErr(status int, msg string) *apiErr {
	return &apiErr{status: status, kind: errKindJSON, msg: msg}
}

func emptyErr(status int) *apiErr {
	return &apiErr{status: status, kind: errKindEmpty}
}

func textErr(status int, msg string) *apiErr {
	return &apiErr{status: status, kind: errKindText, msg: msg}
}

func writeAPIErr(w http.ResponseWriter, e *apiErr) {
	switch e.kind {
	case errKindJSON:
		writeJSON(w, e.status, map[string]string{"error": e.msg})
	case errKindEmpty:
		w.WriteHeader(e.status)
	default:
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.WriteHeader(e.status)
		_, _ = w.Write([]byte(e.msg))
	}
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	b, err := marshalJSON(v)
	if err != nil {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte("Failed to serialize response"))
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_, _ = w.Write(b)
}

func isJSONContentType(ct string) bool {
	if ct == "" {
		return false
	}
	mt, _, err := mime.ParseMediaType(ct)
	if err != nil {
		return false
	}
	mt = strings.ToLower(mt)
	return mt == "application/json" || (strings.HasPrefix(mt, "application/") && strings.HasSuffix(mt, "+json"))
}

func decodeValueBytes(data []byte) (any, error) {
	return decodeBytesValue(data, true)
}

func decodeJSON(data []byte, v any) error {
	return decodeBytesTyped(data, v, true, false)
}

const axumJSONBodyLimit = 2 * 1024 * 1024

func readJSONBody(r *http.Request) ([]byte, *apiErr) {
	body, err := io.ReadAll(io.LimitReader(r.Body, axumJSONBodyLimit+1))
	if err != nil {
		return nil, textErr(http.StatusBadRequest, "Failed to buffer the request body: "+err.Error())
	}
	if len(body) > axumJSONBodyLimit {
		return nil, textErr(http.StatusRequestEntityTooLarge, "Failed to buffer the request body: length limit exceeded")
	}
	return body, nil
}

func decodeRequiredJSON(r *http.Request, v any, _ ...string) *apiErr {
	if !isJSONContentType(r.Header.Get("Content-Type")) {
		return textErr(http.StatusUnsupportedMediaType, "Expected request with `Content-Type: application/json`")
	}
	body, e := readJSONBody(r)
	if e != nil {
		return e
	}
	if err := decodeBytesTyped(body, v, false, true); err != nil {
		var je *jsonError
		if errors.As(err, &je) && je.category == jsonCatData {
			return textErr(http.StatusUnprocessableEntity, "Failed to deserialize the JSON body into the target type: "+err.Error())
		}
		return textErr(http.StatusBadRequest, "Failed to parse the request body as JSON: "+err.Error())
	}
	return nil
}

func decodeOptionalJSON(r *http.Request) (any, *apiErr) {
	if !isJSONContentType(r.Header.Get("Content-Type")) {
		return nil, nil
	}
	body, e := readJSONBody(r)
	if e != nil {
		return nil, nil
	}
	v, err := decodeBytesValue(body, false)
	if err != nil {
		return nil, nil
	}
	return v, nil
}
