package main

import "testing"

func TestRollback(t *testing.T) {
	db := open(t.TempDir() + "/test.db")
	defer db.Close()
	record := func(env, v, action string, ok bool) {
		if (rollback(db, Release{Environment: env, Version: v, Action: action}) == nil) != ok {
			t.Fatalf("unexpected %s %s %s", env, v, action)
		}
	}
	record("stage", "v1", "released", true)
	record("prod", "v2", "released", true)
	record("prod", "v1", "rollback", false)
	record("stage", "v2", "failed", true)
	record("stage", "v1", "rollback", false)
	record("stage", "v3", "released", true)
	record("stage", "v2", "rollback", false)
	record("stage", "v1", "rollback", true)
}
