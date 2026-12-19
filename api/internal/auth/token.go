// Package auth handles sign-in: verifying Google ID tokens and issuing
// Nokori's own session tokens. Session tokens are random 256-bit values; only
// their SHA-256 hash is stored, so a database leak does not leak sessions.
package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
)

// tokenBytes is the session token size: 256 bits (SPEC §14).
const tokenBytes = 32

// NewSessionToken returns a new random session token (sent to the client) and
// its hash (stored in the database).
func NewSessionToken() (token string, hash []byte, err error) {
	b := make([]byte, tokenBytes)
	if _, err := rand.Read(b); err != nil {
		return "", nil, fmt.Errorf("generate session token: %w", err)
	}
	token = base64.RawURLEncoding.EncodeToString(b)
	return token, HashToken(token), nil
}

// HashToken returns the SHA-256 hash of a session token, the form it is stored
// and looked up in.
func HashToken(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

// ValidTokenFormat reports whether s looks like a session token, so obviously
// malformed values are rejected before a database lookup.
func ValidTokenFormat(s string) bool {
	if len(s) != base64.RawURLEncoding.EncodedLen(tokenBytes) {
		return false
	}
	_, err := base64.RawURLEncoding.DecodeString(s)
	return err == nil
}
