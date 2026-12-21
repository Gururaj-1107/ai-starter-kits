package main

import (
    "database/sql"
    "encoding/json"
    "errors"
    "fmt"
    "log"
    "net/http"
    "os"
    "strings"

    _ "modernc.org/sqlite"
)

type Match struct {
    ID, Round int
    A, B, Winner string
}

func open(path string) (*sql.DB, error) {
    db, err := sql.Open("sqlite", path)
    if err != nil { return nil, err }
    db.SetMaxOpenConns(1)
    _, err = db.Exec(`CREATE TABLE IF NOT EXISTS matches(
        id INTEGER PRIMARY KEY, round INTEGER NOT NULL,
        a TEXT, b TEXT, winner TEXT DEFAULT '')`)
    if err != nil { db.Close(); return nil, err }
    return db, nil
}

func pair(tx *sql.Tx, round int, teams []string) error {
    for i := 0; i < len(teams); i += 2 {
        if _, err := tx.Exec("INSERT INTO matches(round,a,b) VALUES(?,?,?)",
            round, teams[i], teams[i+1]); err != nil { return err }
    }
    return nil
}

func register(db *sql.DB, teams []string) error {
    n := len(teams)
    if n < 2 || n > 32 || n&(n-1) != 0 { return errors.New("use 2, 4, 8, 16 or 32 teams") }
    seen := map[string]bool{}
    for i, name := range teams {
        name = strings.TrimSpace(name)
        key := strings.ToLower(name)
        if name == "" || len(name) > 48 || seen[key] { return errors.New("invalid team") }
        teams[i], seen[key] = name, true
    }
    tx, err := db.Begin()
    if err != nil { return err }
    defer tx.Rollback()
    var count int
    if err = tx.QueryRow("SELECT count(*) FROM matches").Scan(&count); err != nil { return err }
    if count > 0 { return errors.New("already started") }
    if err = pair(tx, 1, teams); err != nil { return err }
    return tx.Commit()
}

func record(db *sql.DB, id int, winner string) error {
    tx, err := db.Begin()
    if err != nil { return err }
    defer tx.Rollback()
    var round int
    err = tx.QueryRow(`UPDATE matches SET winner=? WHERE id=? AND winner=''
        AND (a=? OR b=?) RETURNING round`, winner, id, winner, winner).Scan(&round)
    if err != nil { return err }
    rows, err := tx.Query("SELECT winner FROM matches WHERE round=? ORDER BY id", round)
    if err != nil { return err }
    defer rows.Close()
    winners := []string{}
    complete := true
    for rows.Next() {
        var team string
        if err = rows.Scan(&team); err != nil { return err }
        if team == "" { complete = false }
        winners = append(winners, team)
    }
    if err = rows.Err(); err != nil { return err }
    if complete && len(winners) > 1 {
        if err = pair(tx, round+1, winners); err != nil { return err }
    }
    return tx.Commit()
}

func main() {
    db, err := open("cup.db")
    if err != nil { log.Fatal(err) }
    defer db.Close()
    http.HandleFunc("GET /{$}", func(w http.ResponseWriter,r *http.Request){
        http.ServeFile(w,r,"index.html")
    })
    http.HandleFunc("GET /matches",func(w http.ResponseWriter,r *http.Request){
        rows, err := db.Query("SELECT id,round,a,b,winner FROM matches ORDER BY id")
        if err != nil { http.Error(w,"read",500); return }
        defer rows.Close()
        matches := []Match{}
        for rows.Next() {
            var m Match
            if rows.Scan(&m.ID,&m.Round,&m.A,&m.B,&m.Winner) != nil { http.Error(w,"read",500); return }
            matches = append(matches,m)
        }
        if rows.Err()!=nil { http.Error(w,"read",500); return }
        w.Header().Set("Content-Type","application/json")
        json.NewEncoder(w).Encode(matches)
    })
    http.HandleFunc("POST /matches",func(w http.ResponseWriter,r *http.Request){
        var input struct{ Teams []string; ID int; Winner string }
        if json.NewDecoder(http.MaxBytesReader(w,r.Body,8192)).Decode(&input)!=nil {
            http.Error(w,"invalid input",400);return
        }
        var problem error
        if input.Teams!=nil { problem=register(db,input.Teams) } else { problem=record(db,input.ID,input.Winner) }
        if problem!=nil { http.Error(w,"check results",409);return }
        fmt.Fprint(w,"true")
    })
    port:=os.Getenv("PORT")
    if port=="" { port="8093" }
    log.Fatal(http.ListenAndServe("127.0.0.1:"+port,nil))
}
