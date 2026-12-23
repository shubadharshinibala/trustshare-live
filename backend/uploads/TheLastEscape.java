import java.io.*;
import java.util.*;

public class TheLastEscape {
    static class Edge {
        int to, id;
        Edge(int to, int id) { this.to = to; this.id = id; }
    }

    static int n, m, timer;
    static ArrayList<Edge>[] graph;
    static int[] tin, low, comp;
    static boolean[] bridge;
    static int[] parent, parentEdge;
    static int[] chamberCost;
    static ArrayList<Integer> compMinCost;
    static ArrayList<Integer>[] bridgeTree;

    static void dfsBridge(int u, int pe) {
        tin[u] = low[u] = ++timer;
        for (Edge e : graph[u]) {
            if (e.id == pe) continue;
            int v = e.to;
            if (tin[v] == 0) {
                dfsBridge(v, e.id);
                low[u] = Math.min(low[u], low[v]);
                if (low[v] > tin[u]) bridge[e.id] = true;
            } else {
                low[u] = Math.min(low[u], tin[v]);
            }
        }
    }

    static void assignComponents() {
        comp = new int[n + 1];
        Arrays.fill(comp, -1);
        compMinCost = new ArrayList<>();
        int cid = 0;
        for (int s = 1; s <= n; s++) {
            if (comp[s] != -1) continue;
            int min = Integer.MAX_VALUE;
            ArrayDeque<Integer> st = new ArrayDeque<>();
            st.push(s); comp[s] = cid;
            while (!st.isEmpty()) {
                int u = st.pop();
                min = Math.min(min, chamberCost[u]);
                for (Edge e : graph[u]) {
                    if (bridge[e.id]) continue;
                    if (comp[e.to] == -1) {
                        comp[e.to] = cid;
                        st.push(e.to);
                    }
                }
            }
            compMinCost.add(min);
            cid++;
        }

        bridgeTree = new ArrayList[cid];
        for (int i = 0; i < cid; i++) bridgeTree[i] = new ArrayList<>();
        for (int u = 1; u <= n; u++) {
            for (Edge e : graph[u]) {
                if (bridge[e.id] && u < e.to) {
                    int a = comp[u], b = comp[e.to];
                    bridgeTree[a].add(b);
                    bridgeTree[b].add(a);
                }
            }
        }
    }

    public static void main(String[] args) throws Exception {
        FastScanner fs = new FastScanner(System.in);
        n = fs.nextInt();
        m = fs.nextInt();
        chamberCost = new int[n + 1];
        for (int i = 1; i <= n; i++) chamberCost[i] = fs.nextInt();

        graph = new ArrayList[n + 1];
        for (int i = 1; i <= n; i++) graph[i] = new ArrayList<>();
        for (int i = 0; i < m; i++) {
            int u = fs.nextInt(), v = fs.nextInt();
            graph[u].add(new Edge(v, i));
            graph[v].add(new Edge(u, i));
        }

        tin = new int[n + 1];
        low = new int[n + 1];
        bridge = new boolean[m];
        timer = 0;
        for (int i = 1; i <= n; i++) if (tin[i] == 0) dfsBridge(i, -1);

        assignComponents();
        int componentCount = bridgeTree.length;
        boolean initiallySafe = (componentCount == 1 && bridgeTree[0].isEmpty());
        if (initiallySafe) {
            System.out.println(0);
            return;
        }

        ArrayList<Long> leafCosts = new ArrayList<>();
        for (int i = 0; i < componentCount; i++) {
            if (bridgeTree[i].isEmpty()) {
                // A bridge-free connected component needs two connection ports
                // when the original graph has more than one component.
                leafCosts.add((long) compMinCost.get(i));
                leafCosts.add((long) compMinCost.get(i));
            } else if (bridgeTree[i].size() == 1) {
                leafCosts.add((long) compMinCost.get(i));
            }
        }

        long answer = 0;
        long minLeaf = Long.MAX_VALUE;
        for (long c : leafCosts) {
            answer += c;
            minLeaf = Math.min(minLeaf, c);
        }
        if ((leafCosts.size() & 1) == 1) answer += minLeaf;
        System.out.println(answer);
    }

    static class FastScanner {
        private final InputStream in;
        private final byte[] buffer = new byte[1 << 16];
        private int ptr = 0, len = 0;
        FastScanner(InputStream in) { this.in = in; }
        private int read() throws IOException {
            if (ptr >= len) {
                len = in.read(buffer); ptr = 0;
                if (len <= 0) return -1;
            }
            return buffer[ptr++];
        }
        int nextInt() throws IOException {
            int c;
            do { c = read(); } while (c <= ' ' && c != -1);
            int sign = 1;
            if (c == '-') { sign = -1; c = read(); }
            int val = 0;
            while (c > ' ') { val = val * 10 + c - '0'; c = read(); }
            return val * sign;
        }
    }
}
