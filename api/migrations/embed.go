// Package migrations embeds the SQL migrations so the server binary, the
// migrate command and the database tests all apply exactly the same files.
package migrations

import "embed"

// FS holds every *.sql migration in golang-migrate's NNNNNN_name.{up,down}.sql format.
//
//go:embed *.sql
var FS embed.FS
