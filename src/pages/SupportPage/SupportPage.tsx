import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowLeft, BookOpen, Bug, Check, ChevronDown, CircleHelp, Clock3, Headphones,
  LoaderCircle, MessageCircle, Plus, Search, Send, Sparkles, Ticket, X,
} from "lucide-react";
import { supportApi, type SupportTicket, type TicketCategory } from "../../services/supportApi";
import "./SupportPage.css";

type Props = { onBack: () => void };
type SupportTab = "help" | "contact" | "tickets";

const faqs = [
  { category: "Getting Started", question: "How do I create my first project?", answer: "Open My Workspace, choose Create Project or a Quick Create format, enter a project name and select the canvas settings. Your project is saved to your signed-in workspace." },
  { category: "Projects", question: "Where are my projects saved?", answer: "Project details are saved to your Apni Motion Studio account. The full video editing workspace and media relinking workflow are being built as a separate phase." },
  { category: "Brand Kit", question: "What is a Brand Kit used for?", answer: "A Brand Kit stores your brand name, logo reference, tagline, colors and font choices. You can create multiple kits and select one as your default brand." },
  { category: "Plans & Billing", question: "How do the annual plans work?", answer: "The Upgrade to Pro page displays the current annual plan prices from the platform database. Online checkout and automatic plan activation are not enabled yet, so selecting a plan does not charge you or unlock paid storage." },
  { category: "Media Library", question: "Can I upload media to the Media Library now?", answer: "The Media Library entry currently opens the Upgrade to Pro plans page. Persistent cloud media storage will be introduced in a later release. Do not treat the plan page as an active upload or backup service." },
  { category: "Account", question: "How do I update my creator information?", answer: "Open Settings from the sidebar. You can update your display name, phone number, creator type, main content goal, bio, website and social profile links." },
];

const categoryLabels: Record<TicketCategory, string> = {
  general: "General question",
  technical: "Technical issue",
  billing: "Plans & billing",
  bug_report: "Report a bug",
  feature_request: "Feature request",
};

function formatTicketDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export default function SupportPage({ onBack }: Props) {
  const [tab, setTab] = useState<SupportTab>("help");
  const [faqSearch, setFaqSearch] = useState("");
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [ticketsLoading, setTicketsLoading] = useState(false);
  const [ticketsLoaded, setTicketsLoaded] = useState(false);
  const [ticketSaving, setTicketSaving] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<TicketCategory>("general");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const filteredFaqs = useMemo(() => {
    const query = faqSearch.trim().toLowerCase();
    if (!query) return faqs;
    return faqs.filter((item) => `${item.category} ${item.question} ${item.answer}`.toLowerCase().includes(query));
  }, [faqSearch]);

  const loadTickets = async () => {
    setTicketsLoading(true);
    setError("");
    try {
      const result = await supportApi.listTickets();
      setTickets(result);
      setTicketsLoaded(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load your support requests.");
    } finally {
      setTicketsLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "tickets" && !ticketsLoaded && !ticketsLoading) void loadTickets();
  }, [tab, ticketsLoaded, ticketsLoading]);

  const submitTicket = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (ticketSaving) return;
    setTicketSaving(true);
    setError("");
    setNotice("");
    try {
      const created = await supportApi.createTicket({ subject: subject.trim(), category, message: message.trim() });
      setTickets((current) => [created, ...current]);
      setTicketsLoaded(true);
      setSubject("");
      setMessage("");
      setNotice("Your support request has been submitted. You can follow its status in My Tickets.");
      setTab("tickets");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not submit your request.");
    } finally {
      setTicketSaving(false);
    }
  };

  return (
    <section className="ams-support-page" aria-labelledby="ams-support-title">
      <button className="ams-support-back" type="button" onClick={onBack}><ArrowLeft size={16} /> Back to workspace</button>
      <div className="ams-support-hero">
        <div className="ams-support-hero-copy"><span className="ams-support-eyebrow"><Sparkles size={13} /> APNI MOTION STUDIO HELP CENTER</span><h1 id="ams-support-title">How can we help?</h1><p>Find answers, learn the basics, or send a request to our support team.</p></div>
        <div className="ams-support-hero-art"><span><Headphones size={29} /></span><i /><b /><small>SUPPORT CENTER</small></div>
      </div>

      <nav className="ams-support-tabs" aria-label="Support sections">
        <button className={tab === "help" ? "active" : ""} onClick={() => setTab("help")}><BookOpen size={16} /> Help Center</button>
        <button className={tab === "contact" ? "active" : ""} onClick={() => setTab("contact")}><MessageCircle size={16} /> Contact Support</button>
        <button className={tab === "tickets" ? "active" : ""} onClick={() => setTab("tickets")}><Ticket size={16} /> My Tickets{tickets.length > 0 && <small>{tickets.length}</small>}</button>
      </nav>

      {error && <div className="ams-support-alert error">{error}<button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X size={14} /></button></div>}
      {notice && <div className="ams-support-alert success"><Check size={15} />{notice}<button type="button" onClick={() => setNotice("")} aria-label="Dismiss message"><X size={14} /></button></div>}

      {tab === "help" && (
        <div className="ams-support-content-grid">
          <section className="ams-support-card ams-faq-card">
            <div className="ams-support-section-heading"><div><span>HELP ARTICLES</span><h2>Frequently asked questions</h2><p>Quick answers about your workspace and account.</p></div><CircleHelp size={21} /></div>
            <label className="ams-faq-search"><Search size={16} /><input value={faqSearch} onChange={(event) => setFaqSearch(event.target.value)} placeholder="Search help articles..." /></label>
            <div className="ams-faq-list">
              {filteredFaqs.map((item) => {
                const index = faqs.indexOf(item);
                const open = expandedFaq === index;
                return <article className={`ams-faq-item ${open ? "open" : ""}`} key={item.question}>
                  <button type="button" onClick={() => setExpandedFaq(open ? null : index)} aria-expanded={open}><span><small>{item.category}</small><strong>{item.question}</strong></span><ChevronDown size={17} /></button>
                  {open && <p>{item.answer}</p>}
                </article>;
              })}
              {filteredFaqs.length === 0 && <div className="ams-support-empty"><Search size={21} /><strong>No matching articles</strong><span>Try a different search or contact support.</span></div>}
            </div>
          </section>
          <aside className="ams-support-side-stack">
            <section className="ams-support-card ams-support-shortcut"><span className="ams-support-shortcut-icon"><Bug size={18} /></span><h3>Found something broken?</h3><p>Send us the steps and details so the team can investigate the issue.</p><button onClick={() => { setCategory("bug_report"); setTab("contact"); }}>Report a bug <Plus size={14} /></button></section>
            <section className="ams-support-card ams-support-shortcut"><span className="ams-support-shortcut-icon cyan"><MessageCircle size={18} /></span><h3>Need a hand?</h3><p>Tell us what you are trying to do and create a support request.</p><button onClick={() => { setCategory("general"); setTab("contact"); }}>Contact support <Plus size={14} /></button></section>
            <div className="ams-support-company-note"><strong>Apni Motion Studio</strong><p>Creative tools for creators. Support requests submitted here are linked to your signed-in account.</p><small>We will show ticket status here when it is updated.</small></div>
          </aside>
        </div>
      )}

      {tab === "contact" && (
        <div className="ams-support-contact-layout">
          <form className="ams-support-card ams-ticket-form" onSubmit={submitTicket}>
            <div className="ams-support-section-heading"><div><span>CONTACT THE TEAM</span><h2>Send a support request</h2><p>Share enough detail so we can understand and investigate your request.</p></div><Send size={21} /></div>
            <label>Request type<select value={category} onChange={(event) => setCategory(event.target.value as TicketCategory)}><option value="general">General question</option><option value="technical">Technical issue</option><option value="billing">Plans & billing</option><option value="bug_report">Report a bug</option><option value="feature_request">Feature request</option></select></label>
            <label>Subject<input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Briefly describe what you need help with" minLength={4} maxLength={140} required /></label>
            <label>How can we help?<textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Describe what happened, what you expected, and any steps to reproduce it..." rows={7} minLength={10} maxLength={5000} required /></label>
            <div className="ams-ticket-form-foot"><span>Your request is saved to your account. Do not include passwords or payment credentials.</span><button type="submit" disabled={ticketSaving}><Send size={15} />{ticketSaving ? "Submitting..." : "Submit Request"}</button></div>
          </form>
          <aside className="ams-support-card ams-support-guidance"><span className="ams-support-shortcut-icon"><Clock3 size={18} /></span><h3>What happens next?</h3><ol><li><b>1</b><span>Your request is saved with an Open status.</span></li><li><b>2</b><span>You can check it anytime under My Tickets.</span></li><li><b>3</b><span>When support updates the ticket, its status will appear here.</span></li></ol><div className="ams-support-company-note"><strong>Before submitting</strong><p>Never share your password, one-time codes, or full card details in a support message.</p></div></aside>
        </div>
      )}

      {tab === "tickets" && (
        <section className="ams-support-card ams-ticket-list-card">
          <div className="ams-support-section-heading"><div><span>YOUR ACCOUNT</span><h2>My support tickets</h2><p>Requests you have submitted from this account.</p></div><button className="ams-support-new-ticket" onClick={() => setTab("contact")}><Plus size={14} /> New request</button></div>
          {ticketsLoading ? <div className="ams-support-empty"><LoaderCircle className="spin" size={22} /><strong>Loading your requests...</strong></div> : tickets.length === 0 ? <div className="ams-support-empty"><Ticket size={24} /><strong>No support requests yet</strong><span>When you contact support, your requests will appear here.</span><button onClick={() => setTab("contact")}>Create a request <ArrowLeft size={14} /></button></div> : <div className="ams-ticket-list">{tickets.map((ticket) => <article className="ams-ticket-row" key={ticket.id}><span className="ams-ticket-symbol"><Ticket size={17} /></span><div className="ams-ticket-copy"><strong>{ticket.subject}</strong><small>{categoryLabels[ticket.category]} · {formatTicketDate(ticket.createdAt)}</small></div><span className={`ams-ticket-status status-${ticket.status}`}>{ticket.status.replace("_", " ")}</span><p>{ticket.message}</p></article>)}</div>}
        </section>
      )}
    </section>
  );
}
