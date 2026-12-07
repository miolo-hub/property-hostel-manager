package in.miolo.propertymanager;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class HostedOrigin {
    static final String HOST = "web-production-0a77e66e.up.railway.app";
    static final String URL = "https://" + HOST + "/";
    private static final Pattern MONTH = Pattern.compile("(?:^|&)month=((?:19|20|21)\\d{2}-(?:0[1-9]|1[0-2]))(?:&|$)");

    static boolean allows(String value) {
        if (value == null) return false;
        try {
            URI uri = new URI(value);
            return "https".equalsIgnoreCase(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost())
                && uri.getUserInfo() == null && (uri.getPort() == -1 || uri.getPort() == 443);
        } catch (URISyntaxException exception) {
            return false;
        }
    }

    static String reportName(String value) {
        if (!allows(value)) return null;
        URI uri = URI.create(value);
        if (!"/reports.csv".equals(uri.getRawPath())) return null;
        String query = uri.getRawQuery();
        Matcher month = MONTH.matcher(query == null ? "" : query);
        return month.find() ? "property-report-" + month.group(1) + ".csv" : "property-report.csv";
    }

    private HostedOrigin() {}
}
