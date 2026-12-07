package in.miolo.propertymanager;

public final class HostedOriginTest {
    public static void main(String[] args) {
        check(HostedOrigin.allows("https://web-production-0a77e66e.up.railway.app/people"), "hosted pages");
        check(HostedOrigin.allows("https://web-production-0a77e66e.up.railway.app:443/"), "explicit HTTPS port");
        check(!HostedOrigin.allows("http://web-production-0a77e66e.up.railway.app/"), "cleartext");
        check(!HostedOrigin.allows("https://web-production-0a77e66e.up.railway.app.attacker.invalid/"), "lookalike host");
        check(!HostedOrigin.allows("https://web-production-0a77e66e.up.railway.app@attacker.invalid/"), "userinfo impersonation");
        check(!HostedOrigin.allows("https://user@web-production-0a77e66e.up.railway.app/"), "embedded credentials");
        check(!HostedOrigin.allows("https://web-production-0a77e66e.up.railway.app:444/"), "alternate port");
        check(!HostedOrigin.allows("file:///data/local/tmp/index.html"), "file access");
        check(!HostedOrigin.allows(null), "null URI");
        check(HostedOrigin.reportName(HostedOrigin.URL + "reports.csv?month=2026-12&property=1").equals("property-report-2026-12.csv"), "dated export");
        check(HostedOrigin.reportName(HostedOrigin.URL + "reports.csv?month=2026-99").equals("property-report.csv"), "invalid month fallback");
        check(HostedOrigin.reportName(HostedOrigin.URL + "other.csv?month=2026-12") == null, "other paths cannot export");
        check(HostedOrigin.reportName("https://external.invalid/reports.csv") == null, "external export");
        System.out.println("Android host and report policies passed.");
    }

    private static void check(boolean condition, String description) {
        if (!condition) throw new AssertionError(description);
    }
}
