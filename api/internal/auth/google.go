package auth

import (
	"context"
	"errors"
)

// ErrInvalidIDToken means a Google ID token failed verification.
var ErrInvalidIDToken = errors.New("invalid Google ID token")

// GoogleIdentity is what Nokori keeps from a verified Google ID token.
type GoogleIdentity struct {
	Subject string // stable Google account id ("sub")
	Email   string
	Name    string
}

// GoogleVerifier verifies Google ID tokens. The interface lets tests use a fake.
type GoogleVerifier interface {
	Verify(ctx context.Context, idToken string) (GoogleIdentity, error)
}
