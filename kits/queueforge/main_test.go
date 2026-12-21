package main
import "testing"

func TestQueue(t *testing.T){
 path:=t.TempDir()+"/jobs.db"
 q,err:=open(path)
 if err!=nil{t.Fatal(err)}
 j:=Job{Key:"a",Task:"simulate-failure",Payload:"test"}
 if q.enqueue(j)!=nil||q.enqueue(j)!=nil{t.Fatal("duplicate")}
 j.Payload="other"
 if q.enqueue(j)==nil{t.Fatal("key conflict")}
 for _,now:=range []int64{0,1,2,6}{if err:=q.tick(now);err!=nil{t.Fatal(err)}}
 j.Key="b"
 if q.enqueue(j)!=nil||!q.cancel("b")||q.cancel("b"){t.Fatal("cancel")}
 if _,err=q.Exec("UPDATE jobs SET state='running',task='uppercase' WHERE key='b'");err!=nil{t.Fatal(err)}
 q.Close()
 q,err=open(path)
 if err!=nil{t.Fatal(err)}
 defer q.Close()
 if err=q.tick(10);err!=nil{t.Fatal(err)}
 var total int
 err=q.QueryRow("SELECT COUNT(*) FROM jobs WHERE (state='failed' AND attempts=3) OR (state='done' AND result='OTHER')").Scan(&total)
 if err!=nil||total!=2{t.Fatal(total,err)}
}
