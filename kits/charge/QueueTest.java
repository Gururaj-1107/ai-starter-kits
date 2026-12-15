import java.nio.file.*;
import java.util.concurrent.*;

public class QueueTest {
    static void check(boolean ok) { if(!ok) throw new AssertionError(); }
    public static void main(String[] args) throws Exception {
        Path dir=Files.createTempDirectory("charge-test");
        Path file=dir.resolve("station.tsv");
        var queue=new ChargeQueue(file);
        var pool=Executors.newFixedThreadPool(4);
        Callable<Boolean> duplicate=()->{
            try { queue.arrive("ev-1"); return true; }
            catch(IllegalArgumentException e) { return false; }
        };
        try {
            var one=pool.submit(duplicate);
            var two=pool.submit(duplicate);
            check(one.get()!=two.get());
        } finally { pool.shutdown(); }
        queue.arrive("EV-2");
        queue.arrive("EV-3");
        queue.arrive("EV-4");
        var tickets=queue.snapshot();
        queue.leave(tickets.get(0).id(),true);
        try { queue.leave(tickets.get(2).id(),false); throw new AssertionError(); }
        catch(IllegalArgumentException expected) {}
        check(queue.snapshot().get(1).label().equals("EV-3"));
        queue.leave(tickets.get(3).id(),false);
        check(new ChargeQueue(file).snapshot().equals(tickets.subList(1,3)));
        Files.delete(file);
        Files.delete(dir);
        System.out.println("Concurrent duplicate, promotion, stale action, cancellation and restart passed.");
    }
}
