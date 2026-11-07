// ============================================================
// ArticlesPage.tsx — Cybersecurity Awareness Articles
// ============================================================
// Layout from Excalidraw Wireframe:
//   Top:    Navbar (Home About Contact Scan Quiz Articles [Login/Register])
//   Center: "ARTICLES" Heading
//   Grid:   2-Column Article Cards (Article 1, Article 2, etc.)
//           Card background: Pearl White (#F2F4FE)
//           Card body: Scrollable if long, structured cleanly like real articles
//   Bottom: "MORE" Action Button
//   Footer: Shared ScamSense Footer
// ============================================================

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Grid from "@mui/material/Grid";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";

interface Article {
  id: number;
  title: string;
  content: string;
  category: string;
  author_name?: string;
  created_at: string;
}

// Fallback articles in case backend is offline
const FALLBACK_ARTICLES: Article[] = [
  {
    id: 1,
    title: "How to Spot Phishing Emails and Malicious Links",
    category: "phishing",
    created_at: new Date().toISOString(),
    content: `Phishing is one of the most common cyber threats today. Attackers disguise themselves as trusted institutions like banks, courier services, or government bodies.

### Key Red Flags to Watch For:
• Suspicious Sender Domains: Look closely at the email sender address. For example, support@paypaI.com may use an uppercase 'I' instead of lowercase 'l'.
• Urgent or Threatening Language: Messages saying "Account suspended within 24 hours" are designed to create panic so you act before thinking.
• Mismatched Links: Hover over links without clicking. The actual URL may point to a completely different, unverified web server.
• Requests for Sensitive Info: Genuine banks will NEVER ask for your password, PIN, or OTP over email.

### Golden Safety Tip:
Always verify directly with official customer care numbers from verified websites, never from links inside unverified messages.`,
  },
  {
    id: 2,
    title: "Understanding UPI Scams: QR Codes and Money Requests",
    category: "upi",
    created_at: new Date().toISOString(),
    content: `Unified Payments Interface (UPI) has revolutionized digital payments in India, but fraudsters exploit common misconceptions about how it functions.

### The Golden Rule of UPI:
Entering your UPI PIN always DEBITS money from your account. You NEVER need to enter a UPI PIN to RECEIVE money.

### Common UPI Scams:
• OLX / Marketplace QR Code Scam: A fake buyer claims they will pay you by sending a QR code. They ask you to scan it and enter your PIN. Doing so immediately deducts money.
• Collect Request Fraud: Scammers send a "Collect Money" request with a description like "Refund Approved" or "Lottery Prize". Clicking approve transfers funds to the fraudster.
• Screen Sharing Apps: Never install remote access applications like AnyDesk, TeamViewer, or RustDesk on the advice of an unknown caller.

### Defense Strategy:
If anyone sends a QR code claiming it is to "send you money", immediately disconnect and block the number.`,
  },
  {
    id: 3,
    title: "Social Engineering: How Scammers Manipulate Trust",
    category: "social_media",
    created_at: new Date().toISOString(),
    content: `Social engineering relies on human psychology rather than technical hacking tricks. Cybercriminals exploit fear, greed, urgency, and helpfulness to extract sensitive data.

### Common Tactics:
• Digital Arrest Scams: Fraudsters impersonate police or CBI officials over video calls, claiming your Aadhaar is linked to illegal parcels, and threaten arrest unless funds are transferred.
• Fake Job Offers: Telegram and WhatsApp messages promising Rs 3,000 daily for liking YouTube videos or rating hotels.
• Investment & Crypto Frauds: Telegram groups showing falsified profit screenshots tempting victims into depositing money into unauthorized apps.

### Defense Strategy:
Take a pause, verify independently, and report cyber incidents at cybercrime.gov.in or toll-free helpline 1930.`,
  },
];

export const ArticlesPage: React.FC = () => {
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [error] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(2); // Show 2 articles initially to match wireframe (Article 1, Article 2)

  // Fetch articles from backend API
  useEffect(() => {
    const fetchArticles = async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/articles");
        if (res.ok) {
          const json = await res.json();
          if (json.data && json.data.length > 0) {
            setArticles(json.data);
          } else {
            setArticles(FALLBACK_ARTICLES);
          }
        } else {
          setArticles(FALLBACK_ARTICLES);
        }
      } catch (err) {
        console.warn("Could not reach backend, displaying sample awareness articles:", err);
        setArticles(FALLBACK_ARTICLES);
      } finally {
        setLoading(false);
      }
    };

    fetchArticles();
  }, []);

  // Helper to format article content into structured sections and bullet points
  const renderFormattedArticle = (content: string) => {
    const paragraphs = content.split(/\n\n+/);

    return paragraphs.map((block, idx) => {
      const trimmed = block.trim();
      if (!trimmed) return null;

      // Heading 3 (### Heading)
      if (trimmed.startsWith("###")) {
        const headingText = trimmed.replace(/^###\s*/, "");
        return (
          <Typography
            key={idx}
            variant="subtitle1"
            sx={{
              fontWeight: 700,
              color: "#000000",
              mt: 2,
              mb: 1,
              fontSize: "1.05rem",
              borderBottom: "2px solid #E5E7EB",
              pb: 0.5,
            }}
          >
            {headingText}
          </Typography>
        );
      }

      // List items (either bullet or numbered)
      if (trimmed.includes("\n") && (trimmed.includes("•") || trimmed.includes("-") || /^\d+\./.test(trimmed))) {
        const lines = trimmed.split("\n");
        return (
          <Box key={idx} sx={{ my: 1, pl: 1 }}>
            {lines.map((line, lineIdx) => {
              const cleanLine = line.replace(/^[•\-\d+\.]\s*/, "").replace(/\*\*/g, "");
              if (!cleanLine.trim()) return null;
              return (
                <Box
                  key={lineIdx}
                  sx={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 1.5,
                    my: 0.8,
                  }}
                >
                  <Box
                    sx={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      backgroundColor: "#000000",
                      mt: 1,
                      flexShrink: 0,
                    }}
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      color: "#1F2937",
                      fontSize: "0.95rem",
                      lineHeight: 1.6,
                    }}
                  >
                    {cleanLine}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        );
      }

      // Standard body paragraph
      return (
        <Typography
          key={idx}
          variant="body2"
          sx={{
            color: "#374151",
            fontSize: "0.95rem",
            lineHeight: 1.65,
            my: 1.2,
          }}
        >
          {trimmed.replace(/\*\*/g, "")}
        </Typography>
      );
    });
  };

  const getCategoryColor = (category: string) => {
    switch (category.toLowerCase()) {
      case "phishing":
        return { bg: "#FEE2E2", text: "#991B1B" };
      case "upi":
        return { bg: "#FEF3C7", text: "#92400E" };
      case "social_media":
        return { bg: "#E0E7FF", text: "#3730A3" };
      default:
        return { bg: "#E5E7EB", text: "#1F2937" };
    }
  };

  const handleShowMore = () => {
    if (visibleCount >= articles.length) {
      setVisibleCount(2); // Toggle back to initial 2
    } else {
      setVisibleCount((prev) => prev + 2);
    }
  };

  return (
    <Box
      sx={{
        backgroundColor: "#000000",
        color: "#FFFFFF",
        py: { xs: 6, md: 9 },
        minHeight: "calc(100vh - 64px - 180px)",
      }}
    >
      <Container maxWidth="lg">
        {/* Wireframe Centered Title: ARTICLES */}
        <Box sx={{ textAlign: "center", mb: { xs: 5, md: 7 } }}>
          <Typography
            variant="h2"
            component="h1"
            sx={{
              fontWeight: 800,
              fontSize: { xs: "2.5rem", sm: "3.2rem", md: "4rem" },
              letterSpacing: "1px",
              color: "#FFFFFF",
              textTransform: "uppercase",
            }}
          >
            ARTICLES
          </Typography>
          <Typography
            variant="body1"
            sx={{
              color: "#9CA3AF",
              mt: 1.5,
              fontSize: { xs: "1rem", sm: "1.1rem" },
            }}
          >
            Essential cybersecurity knowledge, fraud trends, and practical defense tips.
          </Typography>
        </Box>

        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 10 }}>
            <CircularProgress sx={{ color: "#E7FE55" }} />
          </Box>
        ) : error ? (
          <Alert severity="error" sx={{ mb: 4, borderRadius: "10px" }}>
            {error}
          </Alert>
        ) : (
          <>
            {/* Wireframe Grid: ARTICLE 1 & ARTICLE 2 */}
            <Grid container spacing={{ xs: 3, md: 5 }}>
              {articles.slice(0, visibleCount).map((article, index) => {
                const catStyle = getCategoryColor(article.category);
                return (
                  <Grid item xs={12} md={6} key={article.id}>
                    {/* Header Label: ARTICLE 1 / ARTICLE 2 */}
                    <Typography
                      variant="h5"
                      sx={{
                        fontWeight: 700,
                        color: "#FFFFFF",
                        mb: 2,
                        textTransform: "uppercase",
                        letterSpacing: "0.5px",
                      }}
                    >
                      ARTICLE {index + 1}
                    </Typography>

                    {/* Card Body matching wireframe Pearl White background */}
                    <Card
                      sx={{
                        backgroundColor: "#F2F4FE",
                        color: "#000000",
                        borderRadius: "20px",
                        boxShadow: "0 10px 30px rgba(0, 0, 0, 0.45)",
                        display: "flex",
                        flexDirection: "column",
                        height: "100%",
                        border: "1px solid rgba(255, 255, 255, 0.2)",
                        transition: "transform 0.2s ease, box-shadow 0.2s ease",
                        "&:hover": {
                          transform: "translateY(-4px)",
                          boxShadow: "0 14px 35px rgba(231, 254, 85, 0.15)",
                        },
                      }}
                    >
                      <CardContent sx={{ p: { xs: 3, sm: 4 }, flexGrow: 1, display: "flex", flexDirection: "column" }}>
                        {/* Meta Tags: Category Chip */}
                        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
                          <Chip
                            label={article.category.toUpperCase()}
                            size="small"
                            sx={{
                              backgroundColor: catStyle.bg,
                              color: catStyle.text,
                              fontWeight: 700,
                              fontSize: "0.75rem",
                              borderRadius: "6px",
                            }}
                          />
                          <Typography variant="caption" sx={{ color: "#6B7280", fontWeight: 600 }}>
                            {new Date(article.created_at).toLocaleDateString()}
                          </Typography>
                        </Box>

                        {/* Article Title */}
                        <Typography
                          variant="h5"
                          component="h2"
                          sx={{
                            fontWeight: 800,
                            color: "#000000",
                            fontSize: { xs: "1.25rem", sm: "1.45rem" },
                            lineHeight: 1.3,
                            mb: 2,
                          }}
                        >
                          {article.title}
                        </Typography>

                        {/* Scrollable Structured Body if Content Exceeds Card Height */}
                        <Box
                          sx={{
                            maxHeight: "360px",
                            overflowY: "auto",
                            pr: 1.5,
                            mt: 1,
                            /* Clean custom scrollbar */
                            "&::-webkit-scrollbar": {
                              width: "6px",
                            },
                            "&::-webkit-scrollbar-track": {
                              background: "#E5E7EB",
                              borderRadius: "4px",
                            },
                            "&::-webkit-scrollbar-thumb": {
                              background: "#9CA3AF",
                              borderRadius: "4px",
                            },
                            "&::-webkit-scrollbar-thumb:hover": {
                              background: "#6B7280",
                            },
                          }}
                        >
                          {renderFormattedArticle(article.content)}
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                );
              })}
            </Grid>

            {/* Wireframe Bottom Action: MORE */}
            <Box sx={{ textAlign: "center", mt: { xs: 6, md: 8 } }}>
              <Button
                variant="contained"
                onClick={handleShowMore}
                sx={{
                  backgroundColor: "#E7FE55",
                  color: "#000000",
                  fontWeight: 800,
                  fontSize: "1.1rem",
                  px: 6,
                  py: 1.5,
                  borderRadius: "12px",
                  textTransform: "uppercase",
                  letterSpacing: "1px",
                  "&:hover": {
                    backgroundColor: "#D6ED40",
                  },
                }}
              >
                {visibleCount >= articles.length ? "SHOW LESS" : "MORE"}
              </Button>
            </Box>
          </>
        )}
      </Container>
    </Box>
  );
};
