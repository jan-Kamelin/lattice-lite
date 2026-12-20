package app.latticelite;

import java.util.Collections;

public class Smoke {
    static void check(boolean test) { if(!test) throw new AssertionError(); }
    public static void main(String[] args) {
        long m = Variant.MIB;
        check(Variant.LARGE.check(8100*m, 4100*m, 6000*m, 8,0).isEmpty());
        check(!Variant.LARGE.check(6000*m,4000*m,9000*m,8,0).isEmpty());
        check(!Variant.MEDIUM.check(4100*m,700*m,9000*m,8,0).isEmpty());
        check(Variant.MEDIUM.check(4100*m,1500*m,1000*m,8,700*m).isEmpty());
        check(!Variant.SMALL.check(3100*m,800*m,400*m,8,0).isEmpty());
        check(Variant.SMALL.check(2300*m,700*m,900*m,2,0).isEmpty());
        System.out.println("Device checks passed");
        if (args.length == 0) return;
        String[] output = {""};
        Engine engine = new Engine(text -> output[0] = text);
        engine.run(args[0],"You are Harmonia. Shared notes: The name of my cat is Pepper.",
            Collections.singletonList("user\nWhat is the name of my cat? Just the name."), 2);
        Engine.release();
        System.out.println("Model reply: " + output[0]);
        check(!output[0].isEmpty());
    }
}
