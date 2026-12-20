package app.latticelite;

enum Variant {
    SMALL("270M", 253115424L, 1800, 650, 1,
          "c90975dbd40c0c7b275fefaae758c3415c906238",
          "b1baabd6b729e4041822220d3e648e00d99cac5df86b10dffb77bcccf0688e39"),
    MEDIUM("1B", 806058272L, 3500, 1450, 4,
           "f0b45be0aac41bd6a100a4b5734cad5f67255bfb",
           "8270790f3ab69fdfe860b7b64008d9a19986d8df7e407bb018184caa08798ebd"),
    LARGE("4B", 2489894016L, 7100, 3850, 6,
          "5a3566e716d80f709ed7b79817eaf7733d2a1fce",
          "04a43a22e8d2003deda5acc262f68ec1005fa76c735a9962a8c77042a74a7d19");

    static final long MIB = 1024L * 1024;
    final String label, url, sha;
    final long size;
    final int ram, available, cores;

    Variant(String label, long size, int ram, int available, int cores, String revision, String sha) {
        this.label = label;
        this.size = size;
        this.ram = ram;
        this.available = available;
        this.cores = cores;
        this.sha = sha;
        String name = "gemma-3-" + label.toLowerCase(java.util.Locale.ROOT) + "-it";
        url = "https://huggingface.co/unsloth/" + name + "-GGUF/resolve/" + revision + "/" + name + "-Q4_K_M.gguf";
    }

    String check(long total, long free, long disk, int cpu, long saved) {
        if (total < ram * MIB || cpu < cores) return "Requires more device memory or CPU cores";
        if (free < available * MIB) return "Close other apps to free up RAM";
        if (disk < size - saved + 350 * MIB) return "Free up storage";
        return "";
    }
}
