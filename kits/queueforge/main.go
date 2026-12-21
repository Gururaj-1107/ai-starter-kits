package main

import (
 "database/sql"
 "encoding/json"
 "errors"
 "fmt"
 "log"
 "net/http"
 "os"
 "regexp"
 "strings"
 "time"
 _ "modernc.org/sqlite"
)

type Queue struct{ *sql.DB }
type Job struct {
 Key, Task, Payload, State, Result string
 Attempts int
}

func open(path string) (*Queue,error) {
 db,err:=sql.Open("sqlite",path)
 if err!=nil{return nil,err}
 db.SetMaxOpenConns(1)
 _,err=db.Exec(`CREATE TABLE IF NOT EXISTS jobs (
 key TEXT PRIMARY KEY, task TEXT, payload TEXT, state TEXT DEFAULT 'queued',
 result TEXT DEFAULT '', attempts INTEGER DEFAULT 0, ready INTEGER DEFAULT 0);
 UPDATE jobs SET state='queued' WHERE state='running';`)
 if err!=nil{db.Close();return nil,err}
 return &Queue{db},nil
}

var safeKey=regexp.MustCompile("^[A-Za-z0-9_-]{1,60}$")
func (q *Queue) enqueue(j Job) error {
 if !safeKey.MatchString(j.Key)||len(j.Payload)>200||j.Payload==""||(j.Task!="uppercase"&&j.Task!="simulate-failure"){
  return errors.New("invalid job")
 }
 _,err:=q.Exec("INSERT INTO jobs(key,task,payload) VALUES(?,?,?) ON CONFLICT DO NOTHING",j.Key,j.Task,j.Payload)
 if err!=nil{return err}
 var matches int
 err=q.QueryRow("SELECT COUNT(*) FROM jobs WHERE key=? AND task=? AND payload=?",j.Key,j.Task,j.Payload).Scan(&matches)
 if err!=nil||matches!=1{return errors.New("key conflict")}
 return nil
}

func (q *Queue) cancel(key string) bool {
 r,err:=q.Exec("UPDATE jobs SET state='cancelled' WHERE key=? AND state='queued'",key)
 if err!=nil{return false}
 n,err:=r.RowsAffected()
 return err==nil&&n==1
}

func (q *Queue) tick(now int64) error {
 var j Job
 err:=q.QueryRow(`UPDATE jobs SET state='running',attempts=attempts+1
 WHERE key=(SELECT key FROM jobs WHERE state='queued' AND ready<=? ORDER BY rowid LIMIT 1)
 RETURNING key,task,payload,attempts`,now).Scan(&j.Key,&j.Task,&j.Payload,&j.Attempts)
 if err==sql.ErrNoRows{return nil}
 if err!=nil{return err}
 state,result:="done",strings.ToUpper(j.Payload)
 if j.Task=="simulate-failure"{
  state,result="queued","retry scheduled"
  if j.Attempts>=3{state,result="failed","retry limit reached"}
 }
 _,err=q.Exec("UPDATE jobs SET state=?,result=?,ready=? WHERE key=? AND state='running'",state,result,now+int64(2*j.Attempts),j.Key)
 return err
}

func (q *Queue) list(w http.ResponseWriter,r *http.Request){
 rows,err:=q.Query("SELECT key,task,payload,state,result,attempts FROM jobs ORDER BY rowid DESC LIMIT 100")
 if err!=nil{http.Error(w,"storage",500);return}
 defer rows.Close()
 jobs:=[]Job{}
 counts:=map[string]int{}
 for rows.Next(){
  var j Job
  if rows.Scan(&j.Key,&j.Task,&j.Payload,&j.State,&j.Result,&j.Attempts)!=nil{http.Error(w,"read",500);return}
  jobs=append(jobs,j)
  counts[j.State]++
 }
 if rows.Err()!=nil{http.Error(w,"read",500);return}
 w.Header().Set("Content-Type","application/json")
 json.NewEncoder(w).Encode(map[string]any{"jobs":jobs,"counts":counts})
}

func main(){
 q,err:=open("jobs.db")
 if err!=nil{log.Fatal(err)}
 defer q.Close()
 go func(){for now:=range time.Tick(time.Second){if err:=q.tick(now.Unix());err!=nil{log.Print(err)}}}()
 http.HandleFunc("GET /{$}",func(w http.ResponseWriter,r *http.Request){http.ServeFile(w,r,"index.html")})
 http.HandleFunc("GET /jobs",q.list)
 http.HandleFunc("POST /jobs",func(w http.ResponseWriter,r *http.Request){
  var job Job
  if json.NewDecoder(http.MaxBytesReader(w,r.Body,2048)).Decode(&job)!=nil||q.enqueue(job)!=nil{http.Error(w,"invalid or conflicting job",409);return}
  fmt.Fprint(w,"true")
 })
 http.HandleFunc("DELETE /jobs/{key}",func(w http.ResponseWriter,r *http.Request){
  if !q.cancel(r.PathValue("key")){http.Error(w,"not queued",409);return}
  fmt.Fprint(w,"true")
 })
 port:=os.Getenv("PORT")
 if port==""{port="8092"}
 log.Fatal(http.ListenAndServe("127.0.0.1:"+port,nil))
}
