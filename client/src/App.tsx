import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode
} from "react";
import {
  HashRouter,
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams
} from "react-router-dom";
import {
  Activity,
  Bell,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  CarFront,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Database,
  Download,
  FileText,
  Gauge,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  Wrench,
  X
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

type Role = "client" | "garage" | "admin";
type FuelType = "Petrol" | "Diesel" | "CNG" | "Electric" | "Hybrid";
type JobStatus =
  | "requested"
  | "accepted"
  | "received"
  | "inspection"
  | "awaiting_approval"
  | "approved"
  | "in_progress"
  | "waiting_parts"
  | "ready"
  | "completed"
  | "delivered"
  | "cancelled";

type Task = {
  id: string;
  title: string;
  done: boolean;
};

type Vehicle = {
  id: string;
  clientId: string;
  plate: string;
  make: string;
  model: string;
  year: number;
  fuel: FuelType;
  color: string;
  nextService: string | null;
  lastService: string | null;
  addedOn: string | null;
};

type Job = {
  deliveredDate: string | null;
  id: string;
  code: string;
  vehicleId: string;
  garageId: string | null;
  serviceType: string;
  status: JobStatus;
  concern: string;
  bookingDate: string;
  incomingDate: string | null;
  eta: string | null;
  total: number;
  paid: number;
  tasks: Task[];
};

type Bill = {
  payments: { amount: number; date: string }[];
  id: string;
  number: string;
  jobId: string;
  type: "Estimate" | "Final invoice";
  total: number;
  paid: number;
  issuedAt: string;
};

type DemoUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  garageId?: string;
  emailOptIn?: boolean;
  phone?: string;
  city?: string;
};

type StoreValue = {
  session: DemoUser | null;
  garages: Garage[];
  clients: Client[];
  send: (path: string, body?: unknown) => Promise<any>;
  meta: Meta;
  notifications: Notice[];
  clearError: () => void;
  vehicles: Vehicle[];
  jobs: Job[];
  bills: Bill[];
};

const Store = createContext<StoreValue | null>(null);

function useStore() {
  const value = useContext(Store);
  if (!value) throw new Error("Store provider is missing");
  return value;
}

type Garage = { id: string; name: string; city: string; code: string; status: string; phone: string; address: string; hours: string; services: string; joined: string };
type Client = { id: string; name: string; email: string; phone: string; city: string; joined: string };
type Notice = { id: string; title: string; message: string; at: string; read: boolean };
type Meta = { demo: boolean; otp: boolean; operator: { name: string; email: string } };
type Data = { session: DemoUser | null; vehicles: Vehicle[]; jobs: Job[]; bills: Bill[]; garages: Garage[]; clients: Client[]; notifications: Notice[] };
const empty: Data = { session: null, vehicles: [], jobs: [], bills: [], garages: [], clients: [], notifications: [] };

function offsetDate(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(value);

const dateLabel = (value: string | null) => {
  if (!value) return "Not set";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
};

function daysRemaining(value: string | null) {
  if (!value) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${value}T00:00:00`);
  return Math.ceil((due.getTime() - today.getTime()) / 86400000);
}

const statusText = (status: JobStatus) =>
  status.replace(/_/g, " ").replace(/\b\w/g, (letter: string) => letter.toUpperCase());

const thisMonth = () => offsetDate(0).slice(0, 7);
const closed = (job: Job) => ["delivered", "completed", "cancelled"].includes(job.status);
const jobMonth = (job: Job) => (job.deliveredDate ?? job.eta ?? job.bookingDate).slice(0, 7);
const paidIn = (bills: Bill[], month: string) => bills.reduce((sum, bill) => sum + bill.payments.reduce((t, p) => t + (p.date.startsWith(month) ? p.amount : 0), 0), 0);
const billedIn = (bills: Bill[], month: string) => bills.reduce((sum, bill) => sum + (bill.issuedAt.startsWith(month) ? bill.total : 0), 0);
const unpaidTotal = (bills: Bill[]) => bills.reduce((sum, bill) => sum + Math.max(0, bill.total - bill.paid), 0);
const monthLabel = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

function MonthPicker({ month, onChange }: { month: string; onChange: (value: string) => void }) {
  return (
    <label className="month-picker">Month
      <input type="month" value={month} max={thisMonth()} onChange={(event) => onChange(event.target.value || thisMonth())} />
    </label>
  );
}

function App() {
  const [data, setData] = useState<Data>(empty);
  const [meta, setMeta] = useState<Meta>({ demo: false, otp: false, operator: { name: "AutoNexa", email: "" } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const send = async (path: string, body?: unknown) => {
    try {
      const response = await fetch(`/api/${path}`, body === undefined ? undefined : {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 401) setData(empty);
        throw new Error(result.error);
      }
      if (!result.otpRequired) setData(path === "logout" || !result.session ? empty : result);
      setError("");
      return result;
    } catch (problem) {
      setError(problem instanceof TypeError ? "Cannot reach AutoNexa. Is it still running?" : (problem as Error).message);
      return false;
    }
  };

  // Restore the signed-in user after a refresh, and pick up changes made by others.
  useEffect(() => {
    fetch("/api/meta").then((r) => r.json()).then(setMeta).catch(() => {});
    send("state").finally(() => setLoading(false));
    const refresh = () => { send("state"); };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  const storeValue = useMemo(() => ({ ...data, meta, send, clearError: () => setError("") }), [data, meta]);
  if (loading) return <p className="empty-inline">Loading AutoNexa…</p>;

  return (
    <Store.Provider value={storeValue}>
      {error && <div className="app-error" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss">×</button></div>}
      <HashRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login/:role" element={<LoginPage />} />
          <Route path="/privacy" element={<LegalPage kind="privacy" />} />
          <Route path="/terms" element={<LegalPage kind="terms" />} />

          <Route
            path="/client"
            element={
              <RequireRole role="client">
                <PortalLayout role="client" />
              </RequireRole>
            }
          >
            <Route index element={<ClientOverview />} />
            <Route path="vehicles" element={<ClientVehicles />} />
            <Route path="history" element={<ClientHistory />} />
            <Route path="bills" element={<ClientBills />} />
            <Route path="notifications" element={<ClientNotifications />} />
            <Route path="account" element={<ClientAccount />} />
          </Route>

          <Route
            path="/garage"
            element={
              <RequireRole role="garage">
                <PortalLayout role="garage" />
              </RequireRole>
            }
          >
            <Route index element={<GarageDashboard />} />
            <Route path="jobs" element={<GarageDashboard />} />
            <Route path="profile" element={<GarageProfile />} />
          </Route>

          <Route
            path="/admin"
            element={
              <RequireRole role="admin">
                <PortalLayout role="admin" />
              </RequireRole>
            }
          >
            <Route index element={<AdminOverview />} />
            <Route path="clients" element={<AdminTablePage kind="clients" />} />
            <Route path="garages" element={<AdminTablePage kind="garages" />} />
            <Route path="services" element={<AdminTablePage kind="bookings" />} />
            <Route path="database" element={<DatabasePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </Store.Provider>
  );
}

export default App;

function HomePage() {
  const roles: { role: Role; title: string; description: string; icon: ReactNode }[] = [
    {
      role: "client",
      title: "Vehicle owner",
      description: "Track a service, manage your vehicles and view bills.",
      icon: <CarFront size={20} />
    },
    {
      role: "garage",
      title: "Garage team",
      description: "Manage your service bay, jobs, work items and invoices.",
      icon: <Wrench size={20} />
    },
    {
      role: "admin",
      title: "Administrator",
      description: "Monitor the network, records and service performance.",
      icon: <ShieldCheck size={20} />
    }
  ];

  return (
    <div className="home-page">
      <header className="site-nav">
        <Link className="brand" to="/">
          <span className="brand-mark"><Wrench size={19} /></span>
          <span>AutoNexa<span className="brand-dot">.</span></span>
        </Link>
        
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><Sparkles size={15} /> THE DIGITAL JOB CARD</div>
            <h1>Every service.<br /><span>One clear view.</span></h1>
            <p>
              A calmer way to manage vehicle care. Follow every job from the
              first inspection to the keys back in your hand.
            </p>
            <a className="button button-primary" href="#portals">
              Explore the portals <ArrowRight size={17} />
            </a>
            <div className="hero-proof">
              <span><CheckCircle2 size={16} /> Service updates in one place</span>
              <span><CheckCircle2 size={16} /> Built for owners and workshops</span>
            </div>
          </div>

          <div className="hero-art">
            <div className="orbit orbit-one" />
            <div className="orbit orbit-two" />
            <div className="hero-sticker"><Activity size={16} /> LIVE JOB CARD</div>
            <div className="hero-ticket">
              <div className="ticket-topline">
                <span>WORK ORDER / 1042</span>
                <span className="status-pill status-in_progress">In progress</span>
              </div>
              <div className="hero-car"><CarFront size={42} strokeWidth={1.45} /></div>
              <div className="hero-car-name">Honda City <span>2019 · Petrol</span></div>
              <Plate value="MH 12 AB 4821" />
              <div className="hero-ticket-divider" />
              <div className="ticket-meta">
                <div><small>WORKSHOP</small><strong>Monsoon Motors</strong></div>
                <div><small>EST. READY</small><strong>{dateLabel(offsetDate(3))}</strong></div>
              </div>
              <div className="mini-progress"><span style={{ width: "52%" }} /></div>
              <div className="mini-progress-label"><span>Service progress</span><b>52%</b></div>
            </div>
            <div className="floating-note"><span className="floating-icon"><Check size={16} /></span><span><b>Inspection complete</b><small>Work updated just now</small></span></div>
          </div>
        </section>

        <section className="portal-section" id="portals">
          <div className="section-heading">
            <div>
              <div className="eyebrow">ONE PLATFORM, THREE PERSPECTIVES</div>
              <h2>Choose your workspace</h2>
            </div>
            <p>Sign in to the portal for your role.</p>
          </div>

          <div className="role-grid">
            {roles.map((item, index) => (
              <Link className={`role-card role-card-${item.role}`} to={`/login/${item.role}`} key={item.role}>
                <div className="role-card-top">
                  <span className="role-icon">{item.icon}</span>
                  <span className="role-number">0{index + 1}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <span className="role-card-link">Enter workspace <ArrowRight size={16} /></span>
              </Link>
            ))}
          </div>
          <p className="demo-disclaimer">
            <ShieldCheck size={15} /> <a href="#/privacy">Privacy notice</a> · <a href="#/terms">Terms</a>
          </p>
        </section>
      </main>

      <footer className="home-footer">
        <span className="brand small-brand"><span className="brand-mark"><Wrench size={16} /></span>AutoNexa.</span>
        <span>Digital job cards for the road ahead.</span>
        <span>© {new Date().getFullYear()} AutoNexa</span>
      </footer>
    </div>
  );
}

function Plate({ value }: { value: string }) {
  return (
    <div className="plate">
      <span className="plate-blue">IND</span>
      <span>{value}</span>
    </div>
  );
}

function LoginPage() {
  const params = useParams();
  const role = params.role as Role;
  const navigate = useNavigate();
  const { send, clearError } = useStore();
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [emailOptIn, setEmailOptIn] = useState(false);
  const [otpId, setOtpId] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [registering, setRegistering] = useState(false);

  if (!["client", "garage", "admin"].includes(role)) {
    return <Navigate to="/" replace />;
  }

  const info = {
    client: { label: "OWNER PORTAL", title: "Welcome back.", subtitle: "Your vehicle's next chapter starts here.", icon: <CarFront size={22} /> },
    garage: { label: "WORKSHOP PORTAL", title: "Ready for the next job.", subtitle: "Your service bay, organized and moving.", icon: <Wrench size={22} /> },
    admin: { label: "ADMIN CONSOLE", title: "A clearer view of the network.", subtitle: "Manage service operations in one place.", icon: <ShieldCheck size={22} /> }
  }[role];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const result = otpId
      ? await send("verify", { otpId, code })
      : registering
        ? await send("register", { name, email, password, adult, consent, emailOptIn })
        : await send("login", { email, password, role });
    setBusy(false);
    if (result?.otpRequired) setOtpId(result.otpId);
    else if (result) navigate(`/${role}`);
  };

  return (
    <div className="login-page">
      <Link className="brand login-brand" to="/">
        <span className="brand-mark"><Wrench size={19} /></span>
        <span>AutoNexa<span className="brand-dot">.</span></span>
      </Link>
      <Link className="back-link" to="/">← Back to home</Link>

      <div className="login-card">
        <div className="login-icon">{info.icon}</div>
        <div className="eyebrow">{info.label}</div>
        <h1>{otpId ? "Enter your code." : registering ? "Create your account." : info.title}</h1>
        <p>{info.subtitle}</p>

        <form onSubmit={submit}>
          {otpId ? <>
            <p>We emailed a 6-digit code to {email}. It works for 5 minutes.</p>
            <label className="field-label" htmlFor="otp">Code</label>
            <input id="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value)} />
          </> : <>
          {registering && <>
            <label className="field-label" htmlFor="reg-name">Full name</label>
            <input id="reg-name" required value={name} onChange={(event) => setName(event.target.value)} />
          </>}
          <label className="field-label" htmlFor="login-email">Email address</label>
          <input id="login-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="yourname@example.com" />
          <label className="field-label" htmlFor="login-password">Password</label>
          <input id="login-password" type="password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" />
          {registering && <div className="consents">
            <label><input type="checkbox" required checked={adult} onChange={(event) => setAdult(event.target.checked)} /> I am 18 or older.</label>
            <label><input type="checkbox" required checked={consent} onChange={(event) => setConsent(event.target.checked)} /> <span>I agree to the <a href="#/privacy" target="_blank">privacy notice</a> and <a href="#/terms" target="_blank">terms</a>.</span></label>
            <label><input type="checkbox" checked={emailOptIn} onChange={(event) => setEmailOptIn(event.target.checked)} /> Email me service reminders and sign-in alerts (optional).</label>
          </div>}
          </>}
          <button className="button button-primary button-full" type="submit" disabled={busy}>
            {busy ? "Please wait…" : otpId ? "Verify code" : registering ? "Register" : "Sign in"} <ArrowRight size={17} />
          </button>
        </form>
        {otpId && <button type="button" className="button button-outline button-full" onClick={() => { setOtpId(""); setCode(""); clearError(); }}>Start again</button>}
        {role === "client" && !otpId && (
          <button type="button" className="button button-outline button-full" onClick={() => { setRegistering((value) => !value); clearError(); }}>
            {registering ? "I already have an account" : "New customer? Register"}
          </button>
        )}
        {!otpId && <div className="demo-credentials">
          <span>Example format</span>
          <code>Email: yourname@example.com</code>
          <span>Password: 8 or more characters. Letters, numbers and a symbol are recommended.</span>
        </div>}
        <p className="legal-links"><a href="#/privacy">Privacy</a> · <a href="#/terms">Terms</a></p>
      </div>
    </div>
  );
}

function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { session } = useStore();
  if (!session || session.role !== role) {
    return <Navigate to={`/login/${role}`} replace />;
  }
  return <>{children}</>;
}

function PortalLayout({ role }: { role: Role }) {
  const { session, send, garages, bills, notifications } = useStore();
  const unread = notifications.filter((item) => !item.read).length;
  const navigate = useNavigate();
  const unpaid = bills.filter((bill) => bill.paid < bill.total).length;

  const navItems = {
    client: [
      { to: "/client", label: "Overview", icon: <LayoutDashboard size={18} />, end: true },
      { to: "/client/vehicles", label: "My vehicles", icon: <CarFront size={18} /> },
      { to: "/client/history", label: "Service history", icon: <BookOpen size={18} /> },
      { to: "/client/bills", label: "Bills & payments", icon: <Wallet size={18} /> },
      { to: "/client/notifications", label: "Notifications", icon: <Bell size={18} /> },
      { to: "/client/account", label: "Profile", icon: <ShieldCheck size={18} /> }
    ],
    garage: [
      { to: "/garage", label: "Bay board", icon: <LayoutDashboard size={18} />, end: true },
      { to: "/garage/jobs", label: "Service jobs", icon: <ClipboardList size={18} /> },
      { to: "/garage/profile", label: "Profile", icon: <ShieldCheck size={18} /> }
    ],
    admin: [
      { to: "/admin", label: "Overview", icon: <LayoutDashboard size={18} />, end: true },
      { to: "/admin/clients", label: "Clients", icon: <Users size={18} /> },
      { to: "/admin/garages", label: "Garages", icon: <Building2 size={18} /> },
      { to: "/admin/services", label: "Service bookings", icon: <ClipboardList size={18} /> },
      { to: "/admin/database", label: "Database", icon: <Database size={18} /> }
    ]
  }[role];

  const roleTitle = role === "client" ? "Owner portal" : role === "garage" ? "Workshop portal" : "Admin console";

  return (
    <div className="portal-shell">
      <aside className="sidebar">
        <Link to="/" className="brand sidebar-brand">
          <span className="brand-mark"><Wrench size={18} /></span>
          <span>AutoNexa<span className="brand-dot">.</span></span>
        </Link>

        <div className="workspace-label">WORKSPACE</div>
        <div className="workspace-switcher">
          <span className={`workspace-avatar avatar-${role}`}>
            {role === "client" ? <CarFront size={17} /> : role === "garage" ? <Wrench size={17} /> : <ShieldCheck size={17} />}
          </span>
          <span><b>{roleTitle}</b><small>{role === "garage" ? garages.find((item) => item.id === session?.garageId)?.name : role === "client" ? "Personal account" : "System access"}</small></span>
        </div>

        <nav className="side-nav">
          <span className="nav-caption">MENU</span>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={"end" in item ? item.end : false}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
            >
              {item.icon}<span>{item.label}</span>
              {item.to.endsWith("bills") && unpaid > 0 && <span className="nav-count">{unpaid}</span>}
              {item.to.endsWith("notifications") && unread > 0 && <span className="nav-count">{unread}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <span className="help-badge"><Sparkles size={15} /></span>
            <b>Built around the job card.</b>
            <p>Every update has a place.</p>
          </div>
          <button
            className="button button-primary logout-button"
            onClick={async () => {
              if (await send("logout", {})) navigate("/");
            }}
          >
            <LogOut size={17} /> <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="portal-main">
        <header className="topbar">
          <div className="topbar-mobile-brand"><span className="brand-mark"><Wrench size={16} /></span>AutoNexa.</div>
          <div className="topbar-breadcrumb"><span>Workspace</span><span>/</span><b>{roleTitle}</b></div>
          <div className="topbar-actions">
            <button className="button button-quiet button-small mobile-logout" onClick={async () => { if (await send("logout", {})) navigate("/"); }}><LogOut size={15} /> Sign out</button>
            <div className="user-chip">
              <span className={`user-avatar avatar-${role}`}>{session?.name.slice(0, 1) ?? "M"}</span>
              <span><b>{session?.name}</b><small>{roleTitle}</small></span>
            </div>
          </div>
        </header>
        <div className="portal-content"><Outlet /></div>
      </main>
    </div>
  );
}

function PageHeading({ eyebrow, title, description, action }: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function StatCard({ label, value, note, icon, tone = "orange" }: {
  label: string;
  value: string | number;
  note: string;
  icon: ReactNode;
  tone?: string;
}) {
  return (
    <article className="stat-card">
      <div className="stat-card-top"><span>{label}</span><span className={`stat-icon tone-${tone}`}>{icon}</span></div>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  );
}

function ClientOverview() {
  const { session, vehicles, jobs, bills } = useStore();
  const [bookingOpen, setBookingOpen] = useState(false);
  const myVehicles = vehicles.filter((vehicle) => vehicle.clientId === session?.id);
  const vehicleIds = myVehicles.map((vehicle) => vehicle.id);
  const myJobs = jobs.filter((job) => vehicleIds.includes(job.vehicleId));
  const activeJobs = myJobs.filter((job) => !["delivered", "completed", "cancelled"].includes(job.status));
  const currentJob = activeJobs[0];
  const currentVehicle = vehicles.find((vehicle) => vehicle.id === currentJob?.vehicleId);
  const myBills = bills.filter((bill) => myJobs.some((job) => job.id === bill.jobId));
  const pending = unpaidTotal(myBills);
  const paid = paidIn(myBills, thisMonth());
  const nextAppointment = myJobs.find((job) => job.status === "requested" || job.status === "accepted");

  return (
    <>
      <PageHeading
        eyebrow="YOUR GARAGE, AT A GLANCE"
        title={`Welcome, ${session?.name.split(" ")[0] ?? "there"}.`}
        description="Here's what is happening with your vehicles."
        action={<button className="button button-primary" onClick={() => setBookingOpen(true)}><Plus size={17} /> Book a service</button>}
      />

      {myVehicles.filter((v) => v.nextService && (daysRemaining(v.nextService) ?? 99) <= 7 && !activeJobs.some((job) => job.vehicleId === v.id)).map((v) => {
        const left = daysRemaining(v.nextService) ?? 0;
        return (
          <div className="due-banner" key={v.id}>
            <AlertTriangle size={18} />
            <span><b>{v.plate} {left < 0 ? `service is ${-left} days overdue` : left === 0 ? "service is due today" : `service is due in ${left} days`}</b><small>Last service {dateLabel(v.lastService)} · Due {dateLabel(v.nextService)}</small></span>
            <button className="button button-primary button-small" onClick={() => setBookingOpen(true)}>Book service</button>
          </div>
        );
      })}

      <div className="stats-grid">
        <StatCard label="My vehicles" value={myVehicles.length} note="Registered in your garage" icon={<CarFront size={18} />} tone="orange" />
        <StatCard label="In service" value={activeJobs.length} note="Jobs currently open" icon={<Wrench size={18} />} tone="teal" />
        <StatCard label="Paid this month" value={money(paid)} note={monthLabel(thisMonth())} icon={<Wallet size={18} />} tone="blue" />
        <StatCard label="Outstanding" value={money(pending)} note="Balance due on bills" icon={<Clock3 size={18} />} tone="amber" />
      </div>

      <div className="content-grid client-grid">
        <section>
          <div className="section-title-row">
            <div><div className="eyebrow">DIGITAL JOB CARD</div><h2>Current service</h2></div>
            <Link to="/client/history" className="text-link">Service history <ArrowRight size={15} /></Link>
          </div>

          {currentJob && currentVehicle ? (
            <JobTicket job={currentJob} vehicle={currentVehicle} />
          ) : (
            <div className="empty-card">
              <span className="empty-icon"><CarFront size={23} /></span>
              <h3>No vehicle in the workshop</h3>
              <p>Book a service when your car is ready for its next check-up.</p>
              <button className="button button-primary" onClick={() => setBookingOpen(true)}><Plus size={16} /> Book a service</button>
            </div>
          )}

          <div className="section-title-row history-heading">
            <div><div className="eyebrow">RECENT ACTIVITY</div><h2>Service history</h2></div>
            <Link to="/client/history" className="text-link">View all <ArrowRight size={15} /></Link>
          </div>
          <div className="activity-list">
            {myJobs.filter((job) => ["delivered", "completed"].includes(job.status)).slice(0, 2).map((job) => {
              const vehicle = vehicles.find((item) => item.id === job.vehicleId);
              return (
                <div className="activity-row" key={job.id}>
                  <span className="activity-icon"><CheckCircle2 size={18} /></span>
                  <span className="activity-main"><b>{job.serviceType}</b><small>{vehicle?.make} {vehicle?.model} · {vehicle?.plate}</small></span>
                  <span className="activity-date">{dateLabel(job.bookingDate)}</span>
                  <span className="activity-amount">{money(job.total)}</span>
                </div>
              );
            })}
            {myJobs.filter((job) => ["delivered", "completed"].includes(job.status)).length === 0 && (
              <div className="empty-inline">Completed service records will appear here.</div>
            )}
          </div>
        </section>

        <aside className="client-side-column">
          <div className="side-widget appointment-widget">
            <div className="widget-head"><span className="widget-icon orange-widget"><CalendarDays size={18} /></span><span className="widget-kicker">UP NEXT</span></div>
            {nextAppointment ? (
              <>
                <h3>{nextAppointment.serviceType}</h3>
                <p>{vehicles.find((vehicle) => vehicle.id === nextAppointment.vehicleId)?.plate}</p>
                <div className="appointment-date"><Clock3 size={15} /> Booking sent {dateLabel(nextAppointment.bookingDate)}</div>
                <span className="status-pill status-requested">Awaiting garage</span>
              </>
            ) : (
              <><h3>Nothing scheduled</h3><p>Your next service appointment will show here.</p></>
            )}
          </div>
          <div className="side-widget vehicle-widget">
            <div className="widget-head">
              <span className="widget-icon teal-widget"><CarFront size={18} /></span>
              <Link to="/client/vehicles" className="text-link">All vehicles <ArrowRight size={14} /></Link>
            </div>
            <h3>{myVehicles.length} vehicles registered</h3>
            <div className="mini-vehicle-list">
              {myVehicles.map((vehicle) => (
                <div className="mini-vehicle" key={vehicle.id}>
                  <span className="mini-car"><CarFront size={17} /></span>
                  <span><b>{vehicle.make} {vehicle.model}</b><small>{vehicle.year} · {vehicle.fuel}</small></span>
                  <span className="mini-plate">{vehicle.plate}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="help-strip"><span><ShieldCheck size={18} /></span><p><b>Your data stays yours.</b><br />Only your own vehicles are shown here.</p></div>
        </aside>
      </div>

      {bookingOpen && <BookingModal onClose={() => setBookingOpen(false)} />}
    </>
  );
}

function JobTicket({ job, vehicle }: { job: Job; vehicle: Vehicle }) {
  const progress = job.tasks.length
    ? Math.round((job.tasks.filter((task) => task.done).length / job.tasks.length) * 100)
    : 0;
  const remaining = daysRemaining(job.eta);
  const { garages } = useStore();
  const garage = garages.find((item) => item.id === job.garageId);

  return (
    <article className="job-ticket">
      <div className="ticket-heading">
        <div>
          <span className="ticket-code">JOB CARD / {job.code}</span>
          <span className={`status-pill status-${job.status}`}>{statusText(job.status)}</span>
        </div>
              </div>

      <div className="job-vehicle-row">
        <span className="vehicle-illustration"><CarFront size={31} /></span>
        <div className="job-vehicle-name"><h3>{vehicle.make} {vehicle.model}</h3><span>{vehicle.year} · {vehicle.color} · {vehicle.fuel}</span></div>
        <Plate value={vehicle.plate} />
      </div>

      <div className="job-detail-grid">
        <div><small>GARAGE</small><b>{garage?.name ?? "Waiting for assignment"}</b></div>
        <div><small>VEHICLE RECEIVED</small><b>{dateLabel(job.incomingDate)}</b></div>
        <div><small>ESTIMATED READY</small><b>{dateLabel(job.eta)}</b></div>
        <div className={remaining !== null && remaining < 0 ? "overdue-text" : ""}>
          <small>TIME REMAINING</small>
          <b>{remaining === null ? "Not set" : remaining < 0 ? `${Math.abs(remaining)} days overdue` : remaining === 0 ? "Due today" : `${remaining} days left`}</b>
        </div>
      </div>

      {remaining !== null && remaining < 0 && (
        <div className="overdue-banner"><AlertTriangle size={16} /> This service is past its estimated completion date. Contact the garage for an update.</div>
      )}

      <div className="progress-heading"><span>Service progress</span><b>{progress}%</b></div>
      <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>

      <div className="tracker">
        {(["Received", "Inspection", "Repair", "Ready"] as const).map((stage, index) => {
          const current = stageIndex(job.status);
          const done = index < current;
          const active = index === current;
          return (
            <div className={`tracker-step ${done ? "done" : ""} ${active ? "current" : ""}`} key={stage}>
              <span className="tracker-dot">{done ? <Check size={12} /> : index + 1}</span>
              <small>{stage}</small>
            </div>
          );
        })}
      </div>

      <div className="work-summary">
        <div>
          <span className="work-check"><CheckCircle2 size={15} /></span>
          <span><b>Completed work</b><small>{job.tasks.filter((task) => task.done).map((task) => task.title).join(" · ") || "Work has not started yet."}</small></span>
        </div>
        <div>
          <span className="work-pending"><Clock3 size={15} /></span>
          <span><b>Remaining work</b><small>{job.tasks.filter((task) => !task.done).map((task) => task.title).join(" · ") || "No remaining tasks."}</small></span>
        </div>
      </div>
    </article>
  );
}

function stageIndex(status: JobStatus) {
  if (["requested", "cancelled"].includes(status)) return -1;
  if (["accepted", "received"].includes(status)) return 0;
  if (status === "inspection") return 1;
  if (["awaiting_approval", "approved", "in_progress", "waiting_parts"].includes(status)) return 2;
  return 3;
}

function BookingModal({ onClose }: { onClose: () => void }) {
  const { session, vehicles, garages, send } = useStore();
  const navigate = useNavigate();
  const [garageId, setGarageId] = useState(garages[0]?.id ?? "");
  const myVehicles = vehicles.filter((vehicle) => vehicle.clientId === session?.id);
  const [vehicleId, setVehicleId] = useState(myVehicles[0]?.id ?? "");
  const [serviceType, setServiceType] = useState("Periodic service");
  const [concern, setConcern] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await send("bookings", { vehicleId, garageId, serviceType, concern })) onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal-card">
        <div className="modal-head"><div><div className="eyebrow">NEW JOB CARD</div><h2>Book a service</h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
        <p className="modal-intro">Tell the garage what your vehicle needs. You can follow the job here.</p>
        <form onSubmit={submit}>
          <label className="field-label">Vehicle</label>
          {myVehicles.length === 0 ? (
            <div className="no-vehicle">
              <span>You have no vehicle yet. Add one to book a service.</span>
              <button type="button" className="button button-outline button-full" onClick={() => { onClose(); navigate("/client/vehicles", { state: { add: true } }); }}>
                <Plus size={16} /> Add your vehicle
              </button>
            </div>
          ) : (
            <select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)} required>
              {myVehicles.map((vehicle) => <option value={vehicle.id} key={vehicle.id}>{vehicle.plate} — {vehicle.make} {vehicle.model}</option>)}
            </select>
          )}
          <label className="field-label">Garage</label>
          <select value={garageId} onChange={(event) => setGarageId(event.target.value)} required>
            {garages.map((item) => <option value={item.id} key={item.id}>{item.name}, {item.city}</option>)}
          </select>
          {garages.filter((item) => item.id === garageId && (item.phone || item.address || item.hours || item.services)).map((item) => (
            <p className="garage-info" key={item.id}>
              {[item.address, item.phone && `Phone: ${item.phone}`, item.hours && `Hours: ${item.hours}`, item.services && `Services: ${item.services}`].filter(Boolean).join("\n")}
            </p>
          ))}
          <label className="field-label">Service type</label>
          <select value={serviceType} onChange={(event) => setServiceType(event.target.value)}>
            <option>Periodic service</option><option>Inspection</option><option>Repair</option><option>Tyre service</option><option>Electrical repair</option>
          </select>
          <label className="field-label">What should the garage know?</label>
          <textarea required rows={4} value={concern} onChange={(event) => setConcern(event.target.value)} placeholder="Describe the issue or service you need..." />
          <div className="modal-actions">
            <button className="button button-quiet" type="button" onClick={onClose}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={myVehicles.length === 0}><Plus size={16} /> Send booking request</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ClientVehicles() {
  const { session, vehicles, send } = useStore();
  const location = useLocation();
  const [showForm, setShowForm] = useState(!!location.state?.add);
  const [plate, setPlate] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("2022");
  const [fuel, setFuel] = useState<FuelType>("Petrol");
  const mine = vehicles.filter((vehicle) => vehicle.clientId === session?.id);

  const addVehicle = async (event: FormEvent) => {
    event.preventDefault();
    if (!session) return;
    if (await send("vehicles", { plate, make, model, year, fuel })) {
      setPlate(""); setMake(""); setModel(""); setShowForm(false);
    }
  };

  return (
    <>
      <PageHeading
        eyebrow="YOUR VEHICLE GARAGE"
        title="My vehicles"
        description="Keep the vehicles you own and their service records together."
        action={<button className="button button-primary" onClick={() => setShowForm((value) => !value)}><Plus size={17} /> Add vehicle</button>}
      />

      {showForm && (
        <form className="inline-form vehicle-form" onSubmit={addVehicle}>
          <div className="form-title"><b>Register a vehicle</b><button type="button" className="icon-button" onClick={() => setShowForm(false)}><X size={17} /></button></div>
          <div className="form-grid">
            <label>Registration number<input required value={plate} onChange={(event) => setPlate(event.target.value)} placeholder="MH 12 AB 4821" /></label>
            <label>Make<input required value={make} onChange={(event) => setMake(event.target.value)} placeholder="Honda" /></label>
            <label>Model<input required value={model} onChange={(event) => setModel(event.target.value)} placeholder="City" /></label>
            <label>Manufacturing year<input required type="number" min="1950" max="2100" value={year} onChange={(event) => setYear(event.target.value)} /></label>
            <label>Fuel type<select value={fuel} onChange={(event) => setFuel(event.target.value as FuelType)}><option>Petrol</option><option>Diesel</option><option>CNG</option><option>Electric</option><option>Hybrid</option></select></label>
          </div>
          <button className="button button-primary" type="submit"><Check size={16} /> Save vehicle</button>
        </form>
      )}

      <div className="vehicle-grid">
        {mine.map((vehicle) => (
          <article className="vehicle-card" key={vehicle.id}>
            <div className="vehicle-card-art"><span className="vehicle-card-icon"><CarFront size={38} /></span><span className="vehicle-year">{vehicle.year}</span></div>
            <div className="vehicle-card-body">
              <span className="eyebrow">{vehicle.make.toUpperCase()}</span>
              <h3>{vehicle.model}</h3>
              <Plate value={vehicle.plate} />
              <div className="vehicle-specs"><span>{vehicle.fuel}</span><span>{vehicle.color}</span></div>
              <div className="vehicle-dates">Last service: <b>{dateLabel(vehicle.lastService)}</b><br />Next due: <b>{dateLabel(vehicle.nextService)}</b></div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function ClientHistory() {
  const { session, vehicles, jobs, garages } = useStore();
  const [month, setMonth] = useState(thisMonth());
  const mine = vehicles.filter((vehicle) => vehicle.clientId === session?.id);
  const ids = mine.map((vehicle) => vehicle.id);
  const history = jobs.filter((job) => ids.includes(job.vehicleId) && ["delivered", "completed"].includes(job.status) && jobMonth(job) === month);

  return (
    <>
      <PageHeading eyebrow="PAST WORK" title="Service history" description="Completed services, month by month. Pick a month to see older records." action={<MonthPicker month={month} onChange={setMonth} />} />
      <div className="history-card">
        {history.length === 0 ? <div className="empty-inline">No completed services in {monthLabel(month)}.</div> : history.map((job) => {
          const vehicle = vehicles.find((item) => item.id === job.vehicleId);
          const garage = garages.find((item) => item.id === job.garageId);
          return (
            <article className="history-entry" key={job.id}>
              <div className="history-entry-date"><span className="history-date-icon"><CalendarDays size={17} /></span><span>{dateLabel(job.deliveredDate ?? job.bookingDate)}</span></div>
              <div className="history-entry-main"><h3>{job.serviceType}</h3><p>{vehicle?.make} {vehicle?.model} · {vehicle?.plate} · {garage?.name ?? "Garage not listed"}</p><small>{job.tasks.filter((task) => task.done).map((task) => task.title).join(" · ")}</small></div>
              <div className="history-entry-cost"><span>Service total</span><b>{money(job.total)}</b><span className={`status-pill ${job.paid >= job.total ? "status-delivered" : "status-awaiting_approval"}`}>{job.paid >= job.total ? "Paid" : "Balance due"}</span></div>
            </article>
          );
        })}
      </div>
    </>
  );
}

function ClientBills() {
  const { session, vehicles, jobs, bills } = useStore();
  const [month, setMonth] = useState(thisMonth());
  const vehicleIds = vehicles.filter((vehicle) => vehicle.clientId === session?.id).map((vehicle) => vehicle.id);
  const myJobs = jobs.filter((job) => vehicleIds.includes(job.vehicleId));
  const jobIds = myJobs.map((job) => job.id);
  const allMine = bills.filter((bill) => jobIds.includes(bill.jobId));
  // Bills of the chosen month, plus anything still unpaid, so a balance never disappears.
  const myBills = allMine.filter((bill) => bill.paid < bill.total || bill.issuedAt.startsWith(month) || bill.payments.some((p) => p.date.startsWith(month)));

  return (
    <>
      <PageHeading eyebrow="PAYMENTS & INVOICES" title="Bills and payments" description="Totals start from zero each month. Unpaid balances stay until paid." action={<MonthPicker month={month} onChange={setMonth} />} />
      <div className="bill-summary">
        <div><span>Charges in {monthLabel(month)}</span><b>{money(billedIn(allMine, month))}</b></div>
        <div><span>Paid in {monthLabel(month)}</span><b>{money(paidIn(allMine, month))}</b></div>
        <div><span>Outstanding (all months)</span><b>{money(unpaidTotal(allMine))}</b></div>
      </div>
      <div className="bill-list">
        {myBills.length === 0 && <div className="empty-inline">No bills for {monthLabel(month)}.</div>}
        {myBills.map((bill) => {
          const job = jobs.find((item) => item.id === bill.jobId);
          const vehicle = vehicles.find((item) => item.id === job?.vehicleId);
          const balance = Math.max(0, bill.total - bill.paid);
          return (
            <article className="bill-row" key={bill.id}>
              <span className="bill-file"><FileText size={21} /></span>
              <div className="bill-info"><b>{bill.number}</b><small>{bill.type} · {job?.serviceType} · {vehicle?.plate}</small><small>Issued {dateLabel(bill.issuedAt)}</small></div>
              <div className="bill-total"><small>Bill total</small><b>{money(bill.total)}</b></div>
              <div className="bill-total"><small>{balance ? "Balance due" : "Amount paid"}</small><b className={balance ? "amount-warning" : "amount-good"}>{money(balance || bill.paid)}</b></div>
              <button className="button button-quiet button-small" onClick={() => window.print()}><Download size={15} /> Print</button>
            </article>
          );
        })}
      </div>
    </>
  );
}

function GarageDashboard() {
  const { session, vehicles, jobs, bills, garages, send } = useStore();
  const [month, setMonth] = useState(thisMonth());
  const [search, setSearch] = useState("");
  const allJobs = jobs.filter((job) => job.garageId === session?.garageId);
  const garageBills = bills.filter((bill) => allJobs.some((job) => job.id === bill.jobId));
  // Open and unpaid jobs always show; finished ones show in their own month.
  const garageJobs = allJobs.filter((job) => !closed(job) || job.paid < job.total || jobMonth(job) === month);
  const matching = garageJobs.filter((job) => {
    const vehicle = vehicles.find((item) => item.id === job.vehicleId);
    return `${vehicle?.plate} ${vehicle?.make} ${vehicle?.model} ${job.code}`.toLowerCase().includes(search.toLowerCase());
  });

  const updateStatus = (jobId: string, status: JobStatus) => send(`jobs/${jobId}/status`, { status });
  const addTask = (jobId: string, title: string) => { if (title.trim()) send(`jobs/${jobId}/tasks`, { title }); };
  const toggleTask = (jobId: string, taskId: string) => send(`jobs/${jobId}/toggle`, { taskId });

  return (
    <>
      <PageHeading eyebrow="WORKSHOP BAY BOARD" title="Welcome, team." description="Keep every incoming vehicle moving through the workshop." action={<MonthPicker month={month} onChange={setMonth} />} />
      <div className="stats-grid garage-stats">
        <StatCard label="Assigned vehicles" value={garageJobs.length} note="Jobs assigned to this garage" icon={<CarFront size={18} />} tone="orange" />
        <StatCard label="In progress" value={garageJobs.filter((job) => ["inspection", "in_progress", "waiting_parts"].includes(job.status)).length} note="Active workshop jobs" icon={<Wrench size={18} />} tone="teal" />
        <StatCard label="Waiting approval" value={garageJobs.filter((job) => job.status === "awaiting_approval").length} note="Need a customer response" icon={<Clock3 size={18} />} tone="amber" />
        <StatCard label="Ready to collect" value={garageJobs.filter((job) => job.status === "ready").length} note="Completed workshop work" icon={<CheckCircle2 size={18} />} tone="blue" />
      </div>

      <div className="bill-summary">
        <div><span>Charges in {monthLabel(month)}</span><b>{money(billedIn(garageBills, month))}</b></div>
        <div><span>Received in {monthLabel(month)}</span><b>{money(paidIn(garageBills, month))}</b></div>
        <div><span>Unpaid (all months)</span><b>{money(unpaidTotal(garageBills))}</b></div>
      </div>

      <div className="section-title-row garage-board-heading">
        <div><div className="eyebrow">TODAY AT {garages.find((item) => item.id === session?.garageId)?.name.toUpperCase()}</div><h2>Service bay</h2></div>
        <div className="search-box"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search registration or job..." /></div>
      </div>

      <div className="garage-job-list">
        {matching.map((job) => {
          const vehicle = vehicles.find((item) => item.id === job.vehicleId);
          if (!vehicle) return null;
          return (
            <GarageJobCard
              key={job.id}
              job={job}
              vehicle={vehicle}
              onStatus={updateStatus}
              onAddTask={addTask}
              onToggleTask={toggleTask}
            />
          );
        })}
        {matching.length === 0 && <div className="empty-card"><h3>No matching jobs</h3><p>Try another registration number or search term.</p></div>}
      </div>
    </>
  );
}

function GarageJobCard({
  job,
  vehicle,
  onStatus,
  onAddTask,
  onToggleTask
}: {
  job: Job;
  vehicle: Vehicle;
  onStatus: (jobId: string, status: JobStatus) => void;
  onAddTask: (jobId: string, title: string) => void;
  onToggleTask: (jobId: string, taskId: string) => void;
}) {
  const [newTask, setNewTask] = useState("");
  const [money_, setMoney] = useState("");
  const { bills, send } = useStore();
  const nextService = vehicle.nextService ?? "";
  const bill = bills.find((item) => item.jobId === job.id);
  const balance = bill ? bill.total - bill.paid : 0;
  const days = ["delivered", "completed", "cancelled"].includes(job.status) ? null : daysRemaining(job.eta);
  const remainingTasks = job.tasks.filter((task) => !task.done).length;

  const action = (() => {
    switch (job.status) {
      case "requested": return { label: "Accept booking", next: "accepted" as JobStatus };
      case "accepted": return { label: "Receive vehicle", next: "received" as JobStatus };
      case "received": return { label: "Start inspection", next: "inspection" as JobStatus };
      case "inspection":
      case "awaiting_approval":
      case "approved": return { label: "Start repair", next: "in_progress" as JobStatus };
      case "in_progress":
      case "waiting_parts": return { label: "Mark ready", next: "ready" as JobStatus };
      case "ready": return { label: "Mark delivered", next: "delivered" as JobStatus };
      default: return null;
    }
  })();

  return (
    <article className="garage-job-card">
      <div className="garage-job-main">
        <div className="garage-job-vehicle">
          <span className="vehicle-illustration"><CarFront size={27} /></span>
          <div><span className="ticket-code">{job.code} · {job.serviceType}</span><h3>{vehicle.make} {vehicle.model}</h3><Plate value={vehicle.plate} /></div>
        </div>
        <span className={`status-pill status-${job.status}`}>{statusText(job.status)}</span>
      </div>

      <div className="garage-job-details">
        <span><small>BOOKED</small><b>{dateLabel(job.bookingDate)}</b></span>
        <span><small>RECEIVED</small><b>{dateLabel(job.incomingDate)}</b></span>
        <span className={days !== null && days < 0 ? "overdue-text" : ""}><small>EST. COMPLETION</small><b>{job.eta ? `${dateLabel(job.eta)}${days !== null && days < 0 ? ` · ${Math.abs(days)} days overdue` : ""}` : "Not set"}</b></span>
        <span><small>WORK LEFT</small><b>{remainingTasks} task{remainingTasks === 1 ? "" : "s"}</b></span>
      </div>

      {days !== null && days < 0 && job.status !== "delivered" && (
        <div className="overdue-banner"><AlertTriangle size={16} /> Overdue — update the expected completion date and inform the client.</div>
      )}

      <p className="garage-concern"><b>Customer concern:</b> {job.concern}</p>

      <div className="task-list">
        {job.tasks.map((task) => (
          <label className={`task-item ${task.done ? "task-complete" : ""}`} key={task.id}>
            <input type="checkbox" checked={task.done} onChange={() => onToggleTask(job.id, task.id)} />
            <span className="task-checkbox">{task.done && <Check size={13} />}</span>
            <span>{task.title}</span>
          </label>
        ))}
        {job.tasks.length === 0 && <span className="empty-inline">No work items added yet.</span>}
      </div>

      <form className="add-task-form" onSubmit={(event) => {
        event.preventDefault();
        onAddTask(job.id, newTask);
        setNewTask("");
      }}>
        <input value={newTask} onChange={(event) => setNewTask(event.target.value)} placeholder="Add a work item..." />
        <button className="icon-button add-task-button" type="submit" aria-label="Add work item"><Plus size={17} /></button>
      </form>

      <div className="garage-inputs">
        {job.status === "delivered" && <label>Next service date<input type="date" min={offsetDate(0)} value={nextService} onChange={(event) => event.target.value && send(`jobs/${job.id}/next`, { date: event.target.value })} /></label>}
        <label>Expected completion<input type="date" disabled={["delivered", "completed", "cancelled"].includes(job.status)} min={job.bookingDate} value={job.eta ?? ""} onChange={(event) => event.target.value && send(`jobs/${job.id}/eta`, { eta: event.target.value })} /></label>
        {(!bill || balance > 0) && (
          <form onSubmit={async (event) => {
            event.preventDefault();
            if (await send(`jobs/${job.id}/${bill ? "payment" : "bill"}`, bill ? { amount: money_ } : { total: money_ })) setMoney("");
          }}>
            <label>{bill ? "Payment received (INR)" : "Bill total (INR)"}<input type="number" min="1" required value={money_} onChange={(event) => setMoney(event.target.value)} /></label>
            <button className="button button-quiet button-small" type="submit"><FileText size={15} /> {bill ? "Record payment" : "Create bill"}</button>
          </form>
        )}
      </div>

      <div className="garage-job-footer">
        <span className="garage-balance">Bill <b>{money(job.total)}</b> · Paid <b>{money(job.paid)}</b></span>
        <div className="garage-job-actions">
          {action && <button className="button button-primary button-small" onClick={() => onStatus(job.id, action.next)}>{action.label}<ArrowRight size={15} /></button>}
        </div>
      </div>
    </article>
  );
}

let adminMonthChoice: string | null = null; // kept while moving between admin pages; "" means all months

// Records that belong to the chosen month: booked, delivered, billed, paid or added in it.
function useAdminRecords() {
  const { vehicles, jobs, bills, clients, garages } = useStore();
  const [month, setChoice] = useState(adminMonthChoice ?? thisMonth());
  const setMonth = (value: string) => { adminMonthChoice = value; setChoice(value); };
  const inMonth = (date: string | null) => !month || !!date?.startsWith(month);
  const monthBills = bills.filter((bill) => inMonth(bill.issuedAt) || bill.payments.some((p) => inMonth(p.date)));
  const billJobs = new Set(monthBills.map((bill) => bill.jobId));
  const monthJobs = jobs.filter((job) => inMonth(job.bookingDate) || inMonth(job.deliveredDate) || billJobs.has(job.id));
  const monthVehicles = vehicles.filter((v) => inMonth(v.addedOn) || monthJobs.some((job) => job.vehicleId === v.id));
  return {
    month, setMonth, inMonth,
    period: month ? monthLabel(month) : "All months",
    jobs: monthJobs,
    bills: monthBills,
    vehicles: monthVehicles,
    clients: clients.filter((c) => inMonth(c.joined) || monthVehicles.some((v) => v.clientId === c.id)),
    garages: garages.filter((g) => inMonth(g.joined) || monthJobs.some((job) => job.garageId === g.id)),
    all: { vehicles, jobs, bills, garages }
  };
}

function AdminMonthFilter({ month, onChange }: { month: string; onChange: (value: string) => void }) {
  return (
    <div className="month-filter">
      <MonthPicker month={month} onChange={onChange} />
      <button type="button" className={`button button-small ${month ? "button-outline" : "button-primary"}`} onClick={() => onChange(month ? "" : thisMonth())}>
        {month ? "Show all months" : "Showing all months"}
      </button>
    </div>
  );
}

function AdminOverview() {
  const { month: picked, setMonth, period, jobs, bills, vehicles, clients, garages, all } = useAdminRecords();
  const totalPaid = picked ? paidIn(bills, picked) : all.bills.reduce((sum, bill) => sum + bill.paid, 0);
  const billed = picked ? billedIn(all.bills, picked) : all.bills.reduce((sum, bill) => sum + bill.total, 0);
  const outstanding = unpaidTotal(all.bills);
  const active = jobs.filter((job) => !["delivered", "completed", "cancelled"].includes(job.status)).length;
  const completed = jobs.filter((job) => ["delivered", "completed"].includes(job.status)).length;

  const chartData = useMemo(() => {
    const now = picked ? new Date(`${picked}-01T00:00:00`) : new Date();
    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      const month = date.toLocaleDateString("en-US", { month: "short" });
      const value = paidIn(all.bills, `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`);
      return { month, revenue: value };
    });
  }, [all.bills, picked]);

  return (
    <>
      <PageHeading eyebrow="NETWORK OVERVIEW" title="Operations at a glance" description={`Records for: ${period}`} action={<AdminMonthFilter month={picked} onChange={setMonth} />} />
      <div className="stats-grid admin-stats">
        <StatCard label="Clients" value={clients.length} note={period} icon={<Users size={18} />} tone="orange" />
        <StatCard label="Garages" value={garages.length} note={period} icon={<Building2 size={18} />} tone="teal" />
        <StatCard label="Vehicles" value={vehicles.length} note={period} icon={<CarFront size={18} />} tone="blue" />
        <StatCard label="Open service jobs" value={active} note={`${completed} completed or delivered`} icon={<Activity size={18} />} tone="amber" />
      </div>

      <div className="admin-dashboard-grid">
        <section className="chart-card">
          <div className="section-title-row">
            <div><div className="eyebrow">PAID INVOICE AMOUNTS</div><h2>Revenue trend</h2></div>
            <span className="chart-total"><ArrowDownRight size={15} /> {money(totalPaid)} received</span>
          </div>
          <div className="chart-box">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}>
                <defs><linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ff6b35" stopOpacity={0.22} /><stop offset="100%" stopColor="#ff6b35" stopOpacity={0.01} /></linearGradient></defs>
                <CartesianGrid stroke="#e9e8e1" strokeDasharray="4 5" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fill: "#87909b", fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fill: "#87909b", fontSize: 11 }} />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Area type="monotone" dataKey="revenue" stroke="#ff6b35" strokeWidth={3} fill="url(#revenueGradient)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <p className="chart-footnote">Payments received in each month.</p>
        </section>

        <section className="finance-card">
          <span className="finance-icon"><Wallet size={20} /></span>
          <div className="eyebrow">FINANCIAL SNAPSHOT</div>
          <h2>{money(totalPaid)}</h2>
          <p>Received · {period}</p>
          <div className="finance-divider" />
          <div className="finance-line"><span>Unpaid (all months)</span><b>{money(outstanding)}</b></div>
          <div className="finance-line"><span>Billed · {period}</span><b>{money(billed)}</b></div>
          
        </section>
      </div>

      <section className="admin-recent">
        <div className="section-title-row"><div><div className="eyebrow">RECENT WORK</div><h2>Latest service bookings</h2></div><Link to="/admin/services" className="text-link">All bookings <ArrowRight size={15} /></Link></div>
        <DataTable rows={jobs.slice(0, 5).map((job) => {
          const vehicle = vehicles.find((item) => item.id === job.vehicleId);
          const garage = garages.find((item) => item.id === job.garageId);
          return { "Job code": job.code, "Vehicle": vehicle?.plate ?? "—", "Service": job.serviceType, "Garage": garage?.name ?? "Unassigned", "Status": statusText(job.status), "Estimate (INR)": job.total };
        })} />
      </section>
    </>
  );
}

function AdminTablePage({ kind }: { kind: "clients" | "garages" | "bookings" }) {
  const { send } = useStore();
  const { month, setMonth, period, jobs, vehicles, clients, garages, all } = useAdminRecords();
  const [form, setForm] = useState({ garageName: "", city: "", name: "", email: "", password: "" });
  const [query, setQuery] = useState("");

  const rows: Record<string, unknown>[] = useMemo(() => {
    if (kind === "clients") {
      return clients.map((client) => ({
        "Client": client.name,
        "Email": client.email,
        "Phone": client.phone,
        "City": client.city,
        "Vehicles": vehicles.filter((vehicle) => vehicle.clientId === client.id).length,
        "Account": "Active"
      }));
    }
    if (kind === "garages") {
      return garages.map((garage) => ({
        phone: garage.phone, address: garage.address, opening_hours: garage.hours, services: garage.services,
        "Garage": garage.name,
        "Garage code": garage.code,
        "City": garage.city,
        "Assigned jobs": jobs.filter((job) => job.garageId === garage.id).length,
        "Verification": garage.status
      }));
    }
    return jobs.map((job) => {
      const vehicle = vehicles.find((item) => item.id === job.vehicleId);
      const garage = all.garages.find((item) => item.id === job.garageId);
      return {
        "Job code": job.code,
        "Vehicle": vehicle?.plate ?? "—",
        "Service": job.serviceType,
        "Garage": garage?.name ?? "Unassigned",
        "Status": statusText(job.status),
        "Expected completion": dateLabel(job.eta),
        "Estimate (INR)": job.total
      };
    });
  }, [kind, vehicles, jobs, clients, garages, all.garages]);

  const filtered = rows.filter((row) => JSON.stringify(row).toLowerCase().includes(query.toLowerCase()));
  const pageTitle = kind === "clients" ? "Client directory" : kind === "garages" ? "Garage network" : "Service bookings";

  return (
    <>
      <PageHeading eyebrow="ADMIN MANAGEMENT" title={pageTitle} description={`Records for: ${period}`} action={<AdminMonthFilter month={month} onChange={setMonth} />} />
      {kind === "garages" && (
        <form className="inline-form" onSubmit={async (event) => {
          event.preventDefault();
          if (await send("garages", form)) setForm({ garageName: "", city: "", name: "", email: "", password: "" });
        }}>
          <div className="form-title"><b>Create a garage account</b></div>
          <div className="form-grid">
            {([["garageName", "Garage name", "text"], ["city", "City", "text"], ["name", "Contact person", "text"], ["email", "Login email", "email"], ["password", "Password (8+ characters)", "password"]] as const).map(([key, label, type]) => (
              <label key={key}>{label}<input required type={type} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>
            ))}
          </div>
          <button className="button button-primary" type="submit"><Plus size={16} /> Create garage</button>
        </form>
      )}
      <div className="table-toolbar">
        <div className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${kind}...`} /></div>
        <span className="record-count">{filtered.length} records</span>
      </div>
      <div className="data-card"><DataTable rows={filtered} /></div>
    </>
  );
}

const databaseTables = [
  "clients",
  "garages",
  "vehicles",
  "bookings",
  "service_records",
  "service_tasks",
  "bills",
  "payments"
];

function DatabasePage() {
  const { month, setMonth, inMonth, period, jobs, bills, vehicles, clients, garages, all } = useAdminRecords();
  const [table, setTable] = useState("clients");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const pageSize = 7;

  const data: Record<string, Record<string, unknown>[]> = {
    clients: clients.map((client) => ({
      id: client.id,
      full_name: client.name,
      email: client.email,
      phone: client.phone,
      city: client.city,
      vehicle_count: vehicles.filter((vehicle) => vehicle.clientId === client.id).length,
      account_status: "active"
    })),
    garages: garages.map((garage) => ({
        phone: garage.phone, address: garage.address, opening_hours: garage.hours, services: garage.services,
      id: garage.id,
      garage_code: garage.code,
      garage_name: garage.name,
      city: garage.city,
      assigned_jobs: jobs.filter((job) => job.garageId === garage.id).length,
      verification: garage.status
    })),
    vehicles: vehicles.map((vehicle) => ({
      id: vehicle.id,
      client_id: vehicle.clientId,
      registration_number: vehicle.plate,
      make: vehicle.make,
      model: vehicle.model,
      manufacturing_year: vehicle.year,
      fuel_type: vehicle.fuel
    })),
    bookings: jobs.map((job) => ({
      id: job.id,
      booking_code: job.code,
      vehicle_id: job.vehicleId,
      garage_id: job.garageId ?? "unassigned",
      service_type: job.serviceType,
      status: job.status,
      booking_date: job.bookingDate,
      expected_completion_date: job.eta ?? "not set",
      days_remaining: job.eta ? daysRemaining(job.eta) : "not set"
    })),
    service_records: jobs.filter((job) => ["delivered", "completed"].includes(job.status)).map((job) => ({
      id: `record-${job.id}`,
      booking_id: job.id,
      service_date: job.bookingDate,
      completed_work: job.tasks.filter((task) => task.done).map((task) => task.title).join(", "),
      total_inr: job.total
    })),
    service_tasks: jobs.flatMap((job) => job.tasks.map((task) => ({
      id: task.id,
      booking_id: job.id,
      title: task.title,
      status: task.done ? "completed" : "pending"
    }))),
    bills: bills.map((bill) => ({
      id: bill.id,
      bill_number: bill.number,
      booking_id: bill.jobId,
      bill_type: bill.type,
      total_inr: bill.total,
      paid_inr: bill.paid,
      balance_inr: Math.max(0, bill.total - bill.paid),
      issued_at: bill.issuedAt
    })),
    payments: all.bills.flatMap((bill) => bill.payments.map((payment, index) => ({ payment, index, bill })))
      .filter(({ payment }) => inMonth(payment.date))
      .map(({ payment, index, bill }) => ({
        id: `payment-${bill.id}-${index + 1}`,
        bill_id: bill.id,
        bill_number: bill.number,
        amount_inr: payment.amount,
        payment_status: "completed",
        paid_at: payment.date
      }))
  };

  const allRows = data[table] ?? [];
  const filtered = allRows.filter((row) => JSON.stringify(row).toLowerCase().includes(query.toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visibleRows = filtered.slice(page * pageSize, (page + 1) * pageSize);

  const exportCsv = () => {
    if (!filtered.length) return;
    const columns = Object.keys(filtered[0]);
    const escape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const csv = [columns.map(escape).join(","), ...filtered.map((row) => columns.map((key) => escape(row[key])).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `autonexa-${table}-${month || "all-months"}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeading eyebrow="ADMIN DATABASE CONSOLE" title="Record explorer" description={`Records for: ${period}. Passwords are never shown.`} action={<AdminMonthFilter month={month} onChange={(value) => { setMonth(value); setPage(0); }} />} />
      <div className="database-summary">
        <div className="db-summary-primary"><Database size={19} /><span><b>{Object.values(data).reduce((sum, rows) => sum + rows.length, 0)}</b><small>Records shown</small></span></div>
        <div><b>{clients.length}</b><small>Clients</small></div>
        <div><b>{garages.length}</b><small>Garages</small></div>
        <div><b>{vehicles.length}</b><small>Vehicles</small></div>
        <div><b>{jobs.length}</b><small>Bookings</small></div>
        <div><b>{bills.length}</b><small>Bills</small></div>
      </div>

      <section className="database-card">
        <div className="database-toolbar">
          <div className="database-tabs">
            {databaseTables.map((item) => (
              <button key={item} className={table === item ? "database-tab active" : "database-tab"} onClick={() => { setTable(item); setPage(0); }}>
                {item.replace(/_/g, " ")}
              </button>
            ))}
          </div>
          <div className="table-toolbar">
            <div className="search-box"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder={`Search ${table}...`} /></div>
            <button className="button button-quiet button-small" onClick={exportCsv}><Download size={15} /> Export CSV</button>
          </div>
        </div>

        <div className="database-table-title">
          <div><h2>{table.replace(/_/g, " ")}</h2><span>{filtered.length} matching records</span></div>
          <span className="safe-label"><ShieldCheck size={14} /> Password hashes hidden</span>
        </div>
        <DataTable rows={visibleRows} />

        <div className="pagination">
          <span>Showing {filtered.length === 0 ? 0 : page * pageSize + 1}–{Math.min((page + 1) * pageSize, filtered.length)} of {filtered.length}</span>
          <div>
            <button className="button button-quiet button-small" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button>
            <span className="page-indicator">{page + 1} / {pageCount}</span>
            <button className="button button-quiet button-small" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}>Next</button>
          </div>
        </div>
      </section>
      <p className="demo-disclaimer"><ShieldCheck size={15} /> Stored in data/autonexa.db. This page is read-only.</p>
    </>
  );
}

function DataTable({ rows }: { rows: Record<string, unknown>[] }) {
  if (!rows.length) {
    return <div className="empty-inline">No records match this view.</div>;
  }
  const columns = Object.keys(rows[0]);

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={String(row.id ?? index)}>
              {columns.map((column) => {
                const value = row[column];
                const text = typeof value === "object" ? JSON.stringify(value) : String(value ?? "—");
                return (
                  <td key={column}>
                    {column.toLowerCase().includes("status") || column.toLowerCase().includes("verification")
                      ? <span className="table-status">{text}</span>
                      : text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ClientNotifications() {
  const { notifications, send } = useStore();
  const unread = notifications.some((item) => !item.read);
  return (
    <>
      <PageHeading eyebrow="UPDATES" title="Notifications" description="Service reminders and sign-in alerts for your account."
        action={unread ? <button className="button button-outline" onClick={() => send("notifications/read", {})}><Check size={16} /> Mark all read</button> : undefined} />
      {notifications.length === 0 && <div className="empty-inline">No notifications yet.</div>}
      {notifications.map((item) => (
        <article className={`notice ${item.read ? "" : "notice-unread"}`} key={item.id}>
          <h3>{item.title}</h3>
          <p>{item.message}</p>
          <small>{new Date(`${item.at.replace(" ", "T")}Z`).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small>
        </article>
      ))}
    </>
  );
}

function ClientAccount() {
  const { session, send, meta } = useStore();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [sure, setSure] = useState(false);

  const download = async () => {
    const response = await fetch("/api/export");
    if (!response.ok) return;
    const url = URL.createObjectURL(await response.blob());
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "autonexa-my-data.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeading eyebrow="YOUR ACCOUNT" title="Profile and privacy" description={`Signed in as ${session?.email}`} />
      <ProfileForms />
      <div className="notice">
        <h3>Email alerts</h3>
        <label><input type="checkbox" checked={!!session?.emailOptIn} onChange={(event) => send("preferences", { emailOptIn: event.target.checked })} /> Email me service reminders and sign-in alerts</label>
        {!meta.otp && <p>Email sending is not set up on this server yet. Notifications still appear here.</p>}
      </div>
      <div className="notice">
        <h3>Your data</h3>
        <p>Download a copy of your details, vehicles, services and bills.</p>
        <button className="button button-outline" onClick={download}><Download size={16} /> Download my data</button>
      </div>
      <form className="notice" onSubmit={async (event) => {
        event.preventDefault();
        if (await send("account/delete", { password })) navigate("/");
      }}>
        <h3>Delete account</h3>
        <p>This removes your name, email and vehicle numbers. Bill amounts are kept for accounts. It cannot be undone.</p>
        <label className="field-label" htmlFor="del-pw">Your password</label>
        <input id="del-pw" type="password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        <label><input type="checkbox" required checked={sure} onChange={(event) => setSure(event.target.checked)} /> Yes, delete my account</label>
        <button className="button button-primary" type="submit">Delete account</button>
      </form>
    </>
  );
}

function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const { meta } = useStore();
  const contact = meta.operator.email || "the administrator";
  const sections: [string, string][] = kind === "privacy" ? [
    ["Who runs this service", `${meta.operator.name}. Contact for privacy requests and complaints: ${contact}.`],
    ["What we collect", "Name, email, phone and city if you add them, a scrambled (hashed) password, vehicle numbers and details, service bookings, bills, payments recorded by the garage, notifications, and access logs with your IP address."],
    ["Why we use it", "To manage your vehicle service, show bills, protect your account and, if you agree, email reminders and sign-in alerts."],
    ["Who can see it", "You; the garage you book with (vehicle and job details); and the administrator. We do not sell it. Emails pass through our email provider."],
    ["How long we keep it", "Account data until you delete your account. Bill amounts are kept for accounts. Backups are replaced after 14 days and access logs after 180 days."],
    ["Your choices", "You can download your data, turn email alerts off or delete your account on the Account page. To correct details or complain, write to the contact above. You may also complain to the Data Protection Board of India as the law provides."],
    ["Cookies", "One sign-in cookie, which expires after 8 hours. No advertising or tracking cookies."]
  ] : [
    ["Use of the service", "For people aged 18 or older. Give correct details and add only vehicles you own or are allowed to manage."],
    ["Your account", "Keep your password and codes private. Do not try to access other people's data or disrupt the service."],
    ["Reminders", "Service reminders are a help, not a safety guarantee. Follow your manufacturer's schedule and have faults checked at once."],
    ["Garages and payments", "Garages are responsible for their work and bills. AutoNexa records payments but does not process money."],
    ["Availability", "This is a student project provided as it is, and it may be changed or stopped."],
    ["Contact", `${meta.operator.name}: ${contact}.`]
  ];
  return (
    <div className="legal-page">
      <Link className="back-link" to="/">← Back to home</Link>
      <h1>{kind === "privacy" ? "Privacy notice" : "Terms of use"}</h1>
      {sections.map(([heading, body]) => <section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}
    </div>
  );
}

function ProfileForms() {
  const { session, garages, send } = useStore();
  const garage = garages.find((item) => item.id === session?.garageId);
  const isGarage = session?.role === "garage";
  const [form, setForm] = useState({
    name: session?.name ?? "", phone: (isGarage ? garage?.phone : session?.phone) ?? "", city: (isGarage ? garage?.city : session?.city) ?? "",
    garageName: garage?.name ?? "", address: garage?.address ?? "", hours: garage?.hours ?? "", services: garage?.services ?? ""
  });
  const [email, setEmail] = useState(session?.email ?? "");
  const [emailPassword, setEmailPassword] = useState("");
  const [otpId, setOtpId] = useState("");
  const [code, setCode] = useState("");
  const [passwords, setPasswords] = useState({ current: "", next: "" });
  const [saved, setSaved] = useState("");

  const field = (key: keyof typeof form, label: string, required = false, placeholder = "") => (
    <label>{label}<input required={required} placeholder={placeholder} value={form[key]} onChange={(event) => { setSaved(""); setForm({ ...form, [key]: event.target.value }); }} /></label>
  );

  return (
    <>
      <form className="notice" onSubmit={async (event) => { event.preventDefault(); if (await send("profile", form)) setSaved("profile"); }}>
        <h3>{isGarage ? "Garage details" : "Your details"}</h3>
        <div className="profile-grid">
          {isGarage && field("garageName", "Garage name", true)}
          {field("name", isGarage ? "Contact person" : "Full name", true)}
          {field("phone", "Phone", false, "+91 98765 43210")}
          {field("city", "City", isGarage)}
          {isGarage && field("address", "Address")}
          {isGarage && field("hours", "Opening hours", false, "Mon to Sat, 9 am to 6 pm")}
          {isGarage && field("services", "Services offered", false, "Periodic service, tyres, electrical")}
        </div>
        <button className="button button-primary" type="submit">Save details</button>
        {saved === "profile" && <p role="status">Details saved.</p>}
      </form>

      <form className="notice" onSubmit={async (event) => {
        event.preventDefault();
        const result = otpId ? await send("verify", { otpId, code }) : await send("email", { email, password: emailPassword });
        if (result?.otpRequired) { setOtpId(result.otpId); return; }
        if (result) { setOtpId(""); setCode(""); setEmailPassword(""); setSaved("email"); }
      }}>
        <h3>Sign-in email</h3>
        <div className="profile-grid">
          <label>Email<input type="email" required disabled={!!otpId} value={email} onChange={(event) => { setSaved(""); setEmail(event.target.value); }} /></label>
          {otpId
            ? <label>Code sent to the new email<input required inputMode="numeric" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} /></label>
            : <label>Your password<input type="password" required value={emailPassword} onChange={(event) => setEmailPassword(event.target.value)} /></label>}
        </div>
        <button className="button button-outline" type="submit">{otpId ? "Verify code" : "Change email"}</button>
        {otpId && <button type="button" className="button button-quiet" onClick={() => { setOtpId(""); setCode(""); }}>Cancel</button>}
        {saved === "email" && <p role="status">Email changed.</p>}
      </form>

      <form className="notice" onSubmit={async (event) => {
        event.preventDefault();
        if (await send("password", passwords)) { setPasswords({ current: "", next: "" }); setSaved("password"); }
      }}>
        <h3>Change password</h3>
        <div className="profile-grid">
          <label>Current password<input type="password" required value={passwords.current} onChange={(event) => setPasswords({ ...passwords, current: event.target.value })} /></label>
          <label>New password (8+ characters)<input type="password" required minLength={8} value={passwords.next} onChange={(event) => setPasswords({ ...passwords, next: event.target.value })} /></label>
        </div>
        <button className="button button-outline" type="submit">Change password</button>
        {saved === "password" && <p role="status">Password changed.</p>}
      </form>
    </>
  );
}

function GarageProfile() {
  return (
    <>
      <PageHeading eyebrow="WORKSHOP ACCOUNT" title="Garage profile" description="Clients see these details when they book a service." />
      <ProfileForms />
    </>
  );
}
