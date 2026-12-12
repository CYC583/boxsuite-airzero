import { ImageResponse } from "next/og";

// Social preview card (Devpost, Discord, X): 1200×630, generated at build time
export const alt = "BoxSuite: pick right-sized box sets from real orders to cut cardboard and plastic void fill";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const stats: Array<[string, string]> = [
  // Headline first: per shop, later orders, vs. 6 stock sizes (median of 25 shops, two stock ladders)
  ["−11% to −17%", "packaging per shop on later orders, vs. 6 stock sizes"],
  ["−13.5%", "packaging on 10,000 pooled orders, vs. 4 stock sizes (US mode)"],
  ["7% to 25–27%", "orders at most 50% empty (EU 2030 cap), US / EU mode"],
];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "#F6F7F9",
          color: "#0F172A",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "#0F172A",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#60A5FA",
              fontSize: 36,
              fontWeight: 700,
            }}
          >
            B
          </div>
          <div style={{ fontSize: 40, fontWeight: 700 }}>BoxSuite</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ fontSize: 60, fontWeight: 700, lineHeight: 1.1, maxWidth: 1000 }}>
            Right-size your boxes from real orders and stop filling them with plastic.
          </div>
          <div style={{ fontSize: 26, color: "#475569" }}>
            Simulated on 10,000 real Olist orders · runs in the browser · US and EU modes
          </div>
        </div>
        <div style={{ display: "flex", gap: 24 }}>
          {stats.map(([value, label]) => (
            <div
              key={label}
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                padding: "20px 24px",
                borderRadius: 16,
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
              }}
            >
              <div style={{ fontSize: 40, fontWeight: 700, color: "#047857" }}>{value}</div>
              <div style={{ fontSize: 22, color: "#475569", marginTop: 4 }}>{label}</div>
            </div>
          ))}
        </div>
      </div>
    ),
    size
  );
}
