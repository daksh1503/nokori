package http

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
)

// errBadJSON wraps every body-decoding failure.
var errBadJSON = errors.New("invalid JSON body")

// decodeJSON reads exactly one JSON object into dst, refusing unknown fields
// so typos in field names fail loudly instead of being ignored.
func decodeJSON(r *http.Request, dst any) error {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		var tooBig *http.MaxBytesError
		if errors.As(err, &tooBig) {
			return fmt.Errorf("%w: body too large", errBadJSON)
		}
		return fmt.Errorf("%w: %w", errBadJSON, err)
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return fmt.Errorf("%w: unexpected data after the object", errBadJSON)
	}
	return nil
}

// optional is a PATCH field: Set is false when the field was absent, and Null
// is true when it was sent as null.
type optional[T any] struct {
	Set   bool
	Null  bool
	Value T
}

// UnmarshalJSON records that the field was present.
func (o *optional[T]) UnmarshalJSON(b []byte) error {
	o.Set = true
	if string(b) == "null" {
		o.Null = true
		return nil
	}
	return json.Unmarshal(b, &o.Value)
}

// validationError is a 400 with a field name, safe to show to the client.
type validationError struct {
	Field   string
	Message string
}

func (e *validationError) Error() string { return e.Field + ": " + e.Message }

func invalid(field, format string, args ...any) error {
	return &validationError{Field: field, Message: fmt.Sprintf(format, args...)}
}
