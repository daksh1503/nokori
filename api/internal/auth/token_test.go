package auth

import (
	"bytes"
	"encoding/hex"
	"testing"
)

func TestNewSessionToken(t *testing.T) {
	tok, hash, err := NewSessionToken()
	if err != nil {
		t.Fatal(err)
	}
	if !ValidTokenFormat(tok) {
		t.Errorf("token %q has an invalid format", tok)
	}
	if !bytes.Equal(hash, HashToken(tok)) || len(hash) != 32 {
		t.Error("hash does not match HashToken")
	}
	tok2, _, _ := NewSessionToken()
	if tok == tok2 {
		t.Error("two tokens are equal")
	}
}

// The hash is checked against a published SHA-256 value, not against itself.
func TestHashToken(t *testing.T) {
	const want = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
	if got := hex.EncodeToString(HashToken("abc")); got != want {
		t.Errorf("HashToken(abc) = %s, want %s", got, want)
	}
}

func TestValidTokenFormat(t *testing.T) {
	tok, _, _ := NewSessionToken()
	tests := []struct {
		name string
		in   string
		want bool
	}{
		{"real token", tok, true},
		{"empty", "", false},
		{"one char short", tok[:len(tok)-1], false},
		{"one char long", tok + "A", false},
		{"bad alphabet", "!" + tok[1:], false},
	}
	for _, tt := range tests {
		if got := ValidTokenFormat(tt.in); got != tt.want {
			t.Errorf("%s: got %v, want %v", tt.name, got, tt.want)
		}
	}
}
