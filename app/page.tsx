"use client";


import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Download, Sparkles, Trash2, BarChart3, MessageSquarePlus, Shield, Bus, HeartPulse, Settings } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from "recharts";

/**
 * Crowdsourced Governance Feedback Tool (Hackathon Prototype)
 * - Feedback form (citizen)
 * - Dashboard with charts (leader)
 * - AI Report Card (client-side mock + optional live OpenAI)
 * - LocalStorage persistence + CSV export
 * - Overview/Monetization landing page
 * - Settings page to paste an API key (for demo only)
 */

// -----------------------------
// Types & Constants
// -----------------------------

const SERVICES = [
  { key: "healthcare", label: "Healthcare", icon: HeartPulse },
  { key: "transport", label: "Transport", icon: Bus },
  { key: "policing", label: "Policing", icon: Shield },
  { key: "education", label: "Education", icon: Shield },
] as const;

const LS_ENTRIES = "gov_feedback_entries_v1";
const LS_SETTINGS = "gov_feedback_settings_v1";

// -----------------------------
// Helpers
// -----------------------------

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function saveLS(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
function loadLS(key, fallback) {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}

function averageRating(entries, serviceKey) {
  const filtered = entries.filter((e) => e.service === serviceKey);
  if (!filtered.length) return 0;
  return filtered.reduce((acc, e) => acc + Number(e.rating || 0), 0) / filtered.length;
}

function overallAverage(entries) {
  if (!entries.length) return 0;
  return entries.reduce((acc, e) => acc + Number(e.rating || 0), 0) / entries.length;
}

function basicSentimentScore(text) {
  const positiveWords = ["good","great","excellent","improved","clean","safe","fast","reliable","friendly","affordable"];
  const negativeWords = ["bad","poor","slow","unsafe","dirty","expensive","rude","corrupt","broken","delay","queue"];
  let score = 0;
  const t = (text || "").toLowerCase();
  positiveWords.forEach((w) => (t.includes(w) ? (score += 1) : null));
  negativeWords.forEach((w) => (t.includes(w) ? (score -= 1) : null));
  return score; // >0 positive, <0 negative
}

function aggregateSentiment(entries) {
  if (!entries.length) return 0;
  const total = entries.reduce((acc, e) => acc + basicSentimentScore(e.comment), 0);
  return total / entries.length;
}

function toCSV(entries) {
  const header = ["id","service","rating","comment","ward","createdAt"]; 
  const rows = entries.map(e => [
  e.id,
  e.service,
  e.rating,
  JSON.stringify(e.comment || ""),
  e.ward || "",
  e.createdAt,
]);
return [header, ...rows].map(r => r.join(",")).join("\n");


}

function downloadCSV(entries) {
  const csv = toCSV(entries);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `governance_feedback_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// "AI" report card (client-side mock)
function generateMockReportCard(entries) {
  const byService = SERVICES.map((s) => ({ key: s.key, label: s.label, avg: Number(averageRating(entries, s.key).toFixed(2)) }));
  const overall = Number(overallAverage(entries).toFixed(2));
  const sent = aggregateSentiment(entries);

  const strengths = byService.filter((x) => x.avg >= 3.8).map((x) => `${x.label} performing well (avg ${x.avg}/5)`);
  const weaknesses = byService.filter((x) => x.avg > 0 && x.avg < 3.0).map((x) => `${x.label} needs attention (avg ${x.avg}/5)`);
  const neutral = byService.filter((x) => x.avg >= 3.0 && x.avg < 3.8).map((x) => `${x.label} moderate satisfaction (avg ${x.avg}/5)`);

  const sentimentText = sent > 0.2 ? "Overall public sentiment leans positive." : sent < -0.2 ? "Overall public sentiment leans negative." : "Overall public sentiment is mixed.";

  return {
    headline: overall >= 3.5 ? "Community satisfaction trending upward" : overall <= 2.5 ? "Urgent service improvements required" : "Service delivery at a stable, mid-level",
    overall,
    bullets: {
      strengths: strengths.length ? strengths : ["No standout strengths yet. Focus on fundamentals."],
      watch: neutral.length ? neutral : ["Monitor services for consistency and responsiveness."],
      weaknesses: weaknesses.length ? weaknesses : ["No critical weaknesses detected in current sample."]
    },
    sentimentText,
  };
}

// Optional: call OpenAI for a live report card (demo-only; paste API key in Settings)
async function generateLiveReportCard(entries, apiKey) {
  const byService = SERVICES.map((s) => ({ service: s.label, avg: averageRating(entries, s.key) }));
  const sampleComments = entries
  .slice(0, 8)
  .map((e) => `- [${e.service}] ${e.comment || "(no comment)"}`)
  .join("\n");

  const prompt = `You are an analyst for a county leader. Using these service averages and sample citizen comments, write a concise report card (Strengths, Weaknesses, Opportunities, and 3 Priority Actions). Keep it under 160 words.
Averages: ${JSON.stringify(byService)}
Comments:
${sampleComments}`;

  const body = {
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: "You create clear, neutral public service insights." },
      { role: "user", content: prompt },
    ],
    temperature: 0.3,
  };

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) throw new Error("OpenAI request failed");
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  return text || "(No response)";
}

// -----------------------------
// UI Components
// -----------------------------

function StatChip({ label, value }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-muted px-3 py-1 text-sm">
      <span className="font-medium">{label}</span>
      <Badge variant="secondary">{value}</Badge>
    </div>
  );
}

function SectionTitle({ icon: Icon, title, subtitle }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        <Icon className="h-5 w-5" />
        <h3 className="text-lg font-semibold">{title}</h3>
      </div>
      {subtitle ? <p className="text-sm text-muted-foreground mt-1">{subtitle}</p> : null}
    </div>
  );
}

// --- Feedback Form ---
function FeedbackForm({ onSubmit }) {
  const [service, setService] = useState(SERVICES[0].key);
  const [rating, setRating] = useState(3);
  const [comment, setComment] = useState("");
  const [ward, setWard] = useState("");

  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader>
        <CardTitle className="text-xl">Submit Feedback</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2">
          <Label>Service</Label>
          <Select value={service} onValueChange={setService}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a service" />
            </SelectTrigger>
            <SelectContent>
              {SERVICES.map((s) => (
                <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-2">
          <Label>Rating (1–5)</Label>
          <Input type="number" min={1} max={5} value={rating} onChange={(e) => setRating(Number(e.target.value))} />
        </div>

        <div className="grid gap-2">
          <Label>Ward / Area (optional)</Label>
          <Input value={ward} onChange={(e) => setWard(e.target.value)} placeholder="e.g., Kibra, Westlands" />
        </div>

        <div className="grid gap-2">
          <Label>Comment (optional)</Label>
          <Textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What worked? What needs improvement?" />
        </div>
      </CardContent>
      <CardFooter className="justify-between">
        <div className="text-xs text-muted-foreground">Your feedback helps leaders prioritize improvements.</div>
        <Button onClick={() => {
          const entry = { id: uid(), service, rating: Math.max(1, Math.min(5, Number(rating))), comment, ward, createdAt: new Date().toISOString() };
          onSubmit(entry);
        }}>
          <MessageSquarePlus className="mr-2 h-4 w-4" /> Submit
        </Button>
      </CardFooter>
    </Card>
  );
}

// --- Entries Table ---
function EntriesTable({ entries, onDelete }) {
  return (
    <div className="rounded-2xl border">
      <div className="grid grid-cols-6 gap-2 p-3 text-xs font-semibold text-muted-foreground">
        <div>Date</div>
        <div>Service</div>
        <div>Rating</div>
        <div>Ward</div>
        <div className="col-span-2">Comment</div>
      </div>
      <div className="divide-y">
        {entries.length === 0 && (
          <div className="p-4 text-sm text-muted-foreground">No feedback yet. Add a few entries to see charts and the AI report card.</div>
        )}
        {entries.map((e) => (
          <div key={e.id} className="grid grid-cols-6 gap-2 p-3 items-start">
            <div className="text-sm">{new Date(e.createdAt).toLocaleString()}</div>
            <div className="text-sm capitalize">{e.service}</div>
            <div className="text-sm">{e.rating}</div>
            <div className="text-sm">{e.ward || "—"}</div>
            <div className="col-span-2 text-sm">{e.comment || "—"}</div>
            <div className="col-span-6 flex justify-end">
              <Button variant="ghost" size="icon" onClick={() => onDelete(e.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Charts ---
function ChartsPanel({ entries }) {
  const data = useMemo(() => SERVICES.map((s) => ({ name: s.label, avg: Number(averageRating(entries, s.key).toFixed(2)) })), [entries]);
  const pieData = useMemo(() => [1,2,3,4,5].map((r) => ({ name: `${r}`, value: entries.filter((e) => e.rating === r).length })), [entries]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><BarChart3 className="h-4 w-4"/> Average Score by Service</CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data}>
              <XAxis dataKey="name" />
              <YAxis domain={[0, 5]} />
              <Tooltip />
              <Bar dataKey="avg" radius={[8,8,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Rating Distribution</CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={90} label>
                {pieData.map((_, idx) => (
                  <Cell key={idx} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
}

// --- Report Card ---
function ReportCard({ entries, liveText, onGenerateLive, isLoadingLive }) {
  const report = useMemo(() => generateMockReportCard(entries), [entries]);
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2"><Sparkles className="h-4 w-4"/> AI Report Card</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {liveText ? (
          <>
            <div className="text-sm text-muted-foreground">Live AI summary</div>
            <div className="whitespace-pre-wrap text-sm border rounded-xl p-3">{liveText}</div>
          </>
        ) : (
          <>
            <div className="text-lg font-semibold">{report.headline}</div>
            <div className="flex flex-wrap gap-2">
              <StatChip label="Overall Avg" value={`${report.overall}/5`} />
              <StatChip label="Total Entries" value={entries.length} />
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <SectionTitle icon={Sparkles} title="Strengths" />
                <ul className="list-disc ml-5 text-sm space-y-1">
                  {report.bullets.strengths.map((b, i) => <li key={i}>{b}</li>)}
                </ul>
              </div>
              <div>
                <SectionTitle icon={BarChart3} title="Watch" />
                <ul className="list-disc ml-5 text-sm space-y-1">
                  {report.bullets.watch.map((b, i) => <li key={i}>{b}</li>)}
                </ul>
              </div>
              <div>
                <SectionTitle icon={Shield} title="Weaknesses / Priorities" />
                <ul className="list-disc ml-5 text-sm space-y-1">
                  {report.bullets.weaknesses.map((b, i) => <li key={i}>{b}</li>)}
                </ul>
              </div>
            </div>
            <div className="text-sm text-muted-foreground">{report.sentimentText}</div>
          </>
        )}
        <div className="pt-2">
          <Button disabled={isLoadingLive} onClick={onGenerateLive}>{isLoadingLive ? "Generating…" : "Generate with Live AI"}</Button>
        </div>
      </CardContent>
    </Card>
  );
}

// --- Dashboard (Leader View) ---
function Dashboard({ entries, setEntries, onGenerateLive, liveText, isLoadingLive }) {
  const clearAll = () => { if (confirm("Clear all feedback?")) { setEntries([]); } };
  const deleteOne = (id) => { setEntries((prev) => prev.filter((e) => e.id !== id)); };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <StatChip label="Entries" value={entries.length} />
          <StatChip label="Overall Avg" value={`${overallAverage(entries).toFixed(2)}/5`} />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => downloadCSV(entries)}>
            <Download className="mr-2 h-4 w-4"/> Export CSV
          </Button>
          <Button variant="destructive" onClick={clearAll}>
            <Trash2 className="mr-2 h-4 w-4"/> Clear
          </Button>
        </div>
      </div>

      <ChartsPanel entries={entries} />
      <ReportCard entries={entries} liveText={liveText} onGenerateLive={onGenerateLive} isLoadingLive={isLoadingLive} />
      <EntriesTable entries={entries} onDelete={deleteOne} />
    </div>
  );
}

function Overview() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-xl">What it is</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>Citizens rate public services (healthcare, transport, policing). The app aggregates feedback and produces clear, AI-assisted report cards for leaders and the community.</p>
          <p>Built as a low-code PWA-ready prototype with client-side storage. Works offline for capture; sync/backends can be added later.</p>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-xl">Monetization</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground space-y-2">
          <ul className="list-disc ml-5 space-y-1">
            <li><strong>Analytics subscriptions</strong> for counties, NGOs, and media (custom dashboards, ward-level breakdowns).</li>
            <li><strong>Insights-as-a-service</strong>: monthly AI briefings + quarterly deep dives.</li>
            <li><strong>Sponsored surveys</strong> from partners (e.g., transport authorities).</li>
          </ul>
        </CardContent>
      </Card>

      <Card className="rounded-2xl md:col-span-2">
        <CardHeader>
          <CardTitle className="text-xl">Roadmap</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground grid md:grid-cols-3 gap-3">
          <div>
            <SectionTitle icon={HeartPulse} title="MVP → Pilot" />
            <ul className="list-disc ml-5 space-y-1">
              <li>SMS/USSD intake for feature phones</li>
              <li>WhatsApp bot & moderation</li>
              <li>Geo-tagging & ward verification</li>
            </ul>
          </div>
          <div>
            <SectionTitle icon={Bus} title="Scale" />
            <ul className="list-disc ml-5 space-y-1">
              <li>Role-based admin portal</li>
              <li>API for open data portals</li>
              <li>Alerts & anomaly detection</li>
            </ul>
          </div>
          <div>
            <SectionTitle icon={Shield} title="Governance" />
            <ul className="list-disc ml-5 space-y-1">
              <li>Privacy-preserving analytics</li>
              <li>Audit trails & transparency pages</li>
              <li>Community verification badges</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SettingsPanel({ settings, setSettings }) {
  const [apiKey, setApiKey] = useState(settings.apiKey || "");
  const [useLive, setUseLive] = useState(!!settings.useLive);

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="text-xl flex items-center gap-2"><Settings className="h-5 w-5"/> Settings</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 text-sm">
        <div className="grid gap-2">
          <Label>OpenAI API Key (demo only)</Label>
          <Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="sk-..." />
          <p className="text-xs text-muted-foreground">Stored locally in your browser. For demo purposes only.</p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={useLive} onChange={(e) => setUseLive(e.target.checked)} />
          Enable live AI report card
        </label>
      </CardContent>
      <CardFooter className="justify-end">
        <Button onClick={() => setSettings({ apiKey, useLive })}>Save</Button>
      </CardFooter>
    </Card>
  );
}

// --- Main App ---
export default function GovernanceFeedbackApp() {
  const [entries, setEntries] = useState([]);
  const [activeTab, setActiveTab] = useState("overview");
  const [settings, setSettings] = useState(() => loadLS(LS_SETTINGS, { apiKey: "", useLive: false }));
  const [liveText, setLiveText] = useState("");
  const [loadingLive, setLoadingLive] = useState(false);

  useEffect(() => { setEntries(loadLS(LS_ENTRIES, [])); }, []);
  useEffect(() => { saveLS(LS_ENTRIES, entries); }, [entries]);
  useEffect(() => { saveLS(LS_SETTINGS, settings); }, [settings]);

  const addEntry = (entry) => { setEntries((prev) => [entry, ...prev]); };

  const onGenerateLive = async () => {
    if (!settings.useLive || !settings.apiKey) { alert("Enable live AI and paste your API key in Settings."); return; }
    try {
      setLoadingLive(true);
      const text = await generateLiveReportCard(entries, settings.apiKey);
      setLiveText(text);
      setActiveTab("dashboard");
    } catch (e) {
      alert("Failed to generate with OpenAI. Check your key and network.");
    } finally {
      setLoadingLive(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30 p-4 md:p-8">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="mx-auto max-w-6xl">
        <header className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Crowdsourced Governance Feedback</h1>
            <p className="text-sm text-muted-foreground mt-1">Rate services. Generate AI "report cards". Inform better decisions.</p>
          </div>
          <div className="hidden md:flex gap-2">
            {SERVICES.map(({ key, label, icon: Icon }) => (
              <Badge key={key} className="flex items-center gap-1 capitalize"><Icon className="h-3 w-3" /> {label}</Badge>
            ))}
          </div>
        </header>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="grid gap-4">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="submit">Submit</TabsTrigger>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>

          <TabsContent value="overview"><Overview /></TabsContent>

          <TabsContent value="submit">
            <div className="grid md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <FeedbackForm onSubmit={addEntry} />
              </div>
              <div className="grid gap-4">
                <Card className="rounded-2xl">
                  <CardHeader>
                    <CardTitle className="text-base">How it works</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm space-y-2 text-muted-foreground">
                    <p>1) Choose a service and give a rating from 1–5.</p>
                    <p>2) Optionally add a comment and ward/area.</p>
                    <p>3) View the dashboard to see charts and the AI report card generated from community input.</p>
                  </CardContent>
                </Card>
                <Card className="rounded-2xl">
                  <CardHeader>
                    <CardTitle className="text-base">Privacy</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-muted-foreground">
                    No personal identifiers are collected in this prototype. Data remains in your browser (localStorage).
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="dashboard">
            <Dashboard entries={entries} setEntries={setEntries} onGenerateLive={onGenerateLive} liveText={liveText} isLoadingLive={loadingLive} />
          </TabsContent>

          <TabsContent value="settings">
            <SettingsPanel settings={settings} setSettings={setSettings} />
          </TabsContent>
        </Tabs>

        <footer className="mt-8 text-center text-xs text-muted-foreground">
          Built for hackathon demo • Low-code React prototype • PWA-ready • Optional live AI
        </footer>
      </motion.div>
    </div>
  );
}