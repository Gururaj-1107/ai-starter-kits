package main

import "testing"

func TestEscalate(t *testing.T) {
	db := open(":memory:")
	defer db.Close()
	for _, action := range []string{"open", "escalate", "resolve"} {
		if err := escalate(db, Incident{1, "api", "P1", action, "", ""}); err != nil {
			t.Fatal(err)
		}
	}
	if escalate(db, Incident{ID: 1, Action: "escalate"}) == nil {
		t.Fatal("resolved incident changed")
	}
	if escalate(db, Incident{Service: "bad", Severity: "P4", Action: "open"}) == nil {
		t.Fatal("bad severity")
	}
}
