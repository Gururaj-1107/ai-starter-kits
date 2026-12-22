package main

import (
	"database/sql"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRollout(t *testing.T) {
	f := Flag{"beta", "test", 30}
	for _, n := range []int{0, 30, 100} {
		f.Percent = n
		a := enabled(f, "demo")
		if a != enabled(f, "demo") || n == 100 && !a || n == 0 && a {
			t.Fatal("unstable rollout")
		}
	}
}
func TestHistory(t *testing.T) {
	db, _ := sql.Open("sqlite", ":memory:")
	defer db.Close()
	app := server(db)
	call := func(method, path, body string, code int) string {
		w := httptest.NewRecorder()
		app.ServeHTTP(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		if w.Code != code {
			t.Fatal(w.Code)
		}
		return w.Body.String()
	}
	call("POST", "/flags", "{\"name\":\"beta\",\"env\":\"test\",\"percent\":101}", 400)
	call("POST", "/flags", "{\"name\":\"beta\",\"env\":\"test\",\"percent\":100}", 200)
	if !strings.Contains(call("GET", "/flags?name=beta&env=test&user=a", "", 200), "100%") || strings.Contains(call("GET", "/flags?name=beta&env=production&user=a", "", 200), "100%") {
		t.Fatal("environment isolation")
	}
}
