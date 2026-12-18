package auth

import (
	"context"
	"errors"
	"fmt"

	"google.golang.org/api/idtoken"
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

// googleVerifier checks tokens with Google's official idtoken package: the
// signature against Google's rotating public keys, expiry, issuer, and that
// the audience is our OAuth client id.
type googleVerifier struct {
	clientID  string
	validator *idtoken.Validator
}

// NewGoogleVerifier returns a verifier for tokens issued to clientID.
func NewGoogleVerifier(ctx context.Context, clientID string) (GoogleVerifier, error) {
	if clientID == "" {
		return nil, errors.New("google client id is required")
	}
	v, err := idtoken.NewValidator(ctx)
	if err != nil {
		return nil, fmt.Errorf("create google token validator: %w", err)
	}
	return &googleVerifier{clientID: clientID, validator: v}, nil
}

// Verify validates idToken and returns the account it belongs to. Accounts
// whose email Google has not verified are refused.
func (g *googleVerifier) Verify(ctx context.Context, idToken string) (GoogleIdentity, error) {
	p, err := g.validator.Validate(ctx, idToken, g.clientID)
	if err != nil {
		// The error text can include token details, so it is not wrapped.
		return GoogleIdentity{}, ErrInvalidIDToken
	}
	email, _ := p.Claims["email"].(string)
	verified, _ := p.Claims["email_verified"].(bool)
	name, _ := p.Claims["name"].(string)
	if p.Subject == "" || email == "" || !verified {
		return GoogleIdentity{}, ErrInvalidIDToken
	}
	return GoogleIdentity{Subject: p.Subject, Email: email, Name: name}, nil
}
