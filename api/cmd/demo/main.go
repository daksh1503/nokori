//go:build js

// Command demo is the API of "Try the demo", compiled to WebAssembly and run by
// a Web Worker in the visitor's browser (SPEC §9.4). Build it with `make demo`.
package main

import (
	"syscall/js"
	"time"
	_ "time/tzdata" // a browser has no zone files

	"github.com/daksh1503/nokori/api/internal/demoapi"
)

func main() {
	api := demoapi.New()
	// nokoriRequest(now in ms, method, path, body) returns [status, body].
	js.Global().Set("nokoriRequest", js.FuncOf(func(_ js.Value, args []js.Value) any {
		status, body := api.Do(time.UnixMilli(int64(args[0].Float())), args[1].String(), args[2].String(), args[3].String())
		return []any{status, body}
	}))
	js.Global().Call("nokoriReady")
	select {}
}
