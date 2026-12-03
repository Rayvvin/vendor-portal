import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Image as ImageIcon,
  Loader2,
  Package,
  Search,
  Upload,
  X,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { supabase } from "../../supabase/SupabaseConfig";
import { MEDIA_BUCKET } from "../constants";
import { uploadMediaFile } from "../services/api";

/* ── Official Rayvvin Wordmark ───────────────────────────────────────────── */
export const RayvvinLogo: React.FC<{
  variant?: "dark" | "light";
  className?: string;
}> = ({ variant = "dark", className }) => (
  <img
    src={
      variant === "light"
        ? "/assets/img/rayvvin_pngs/Logo (1).png"
        : "/assets/img/rayvvin_pngs/Logo.png"
    }
    alt="Rayvvin"
    className={clsx("h-6 w-auto object-contain select-none", className)}
  />
);

/* ── Editorial Page Masthead ─────────────────────────────────────────────── */
export const PageMasthead: React.FC<{
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, actions }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
    <div className="min-w-0">
      {eyebrow && (
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand mb-1">
          {eyebrow}
        </p>
      )}
      <h1 className="font-display text-2xl sm:text-[28px] font-bold tracking-tight text-ink leading-tight">
        {title}
      </h1>
      {subtitle && (
        <p className="text-sm text-muted-ink mt-1 max-w-2xl leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </div>
);

/* ── Back Navigation Strip for Detail Workbenches ────────────────────────── */
export const WorkbenchBackBar: React.FC<{
  to: string;
  label: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}> = ({ to, label, meta, actions }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line no-print">
    <div className="flex items-center gap-3 min-w-0">
      <Link
        to={to}
        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-line bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>{label}</span>
      </Link>
      {meta && <div className="flex items-center gap-2 min-w-0">{meta}</div>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

/* ── Architectural Hairline Card ─────────────────────────────────────────── */
export const HairlineCard: React.FC<{
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}> = ({ title, subtitle, action, children, className, bodyClassName }) => (
  <section
    className={clsx(
      "bg-surface border border-line rounded-xl shadow-hairline overflow-hidden",
      className
    )}
  >
    {(title || action) && (
      <div className="px-5 py-3.5 border-b border-line flex items-center justify-between gap-3">
        <div className="min-w-0">
          {title && (
            <h2 className="font-display text-sm font-bold text-ink tracking-tight truncate">
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="text-xs text-muted-ink mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    )}
    <div className={clsx("p-5", bodyClassName)}>{children}</div>
  </section>
);

/* ── KPI Metric Tile ─────────────────────────────────────────────────────── */
export const MetricTile: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  badge?: string;
  tone?: "default" | "brand" | "saffron" | "danger";
  icon?: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
}> = ({ label, value, hint, badge, tone = "default", icon: Icon, onClick }) => {
  const accentBorder =
    tone === "brand"
      ? "border-t-2 border-t-[#2C7865]"
      : tone === "saffron"
      ? "border-t-2 border-t-[#D96B27]"
      : tone === "danger"
      ? "border-t-2 border-t-rose-600"
      : "";

  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={clsx(
        "w-full text-left bg-surface border border-line rounded-xl p-5 shadow-hairline transition-colors",
        accentBorder,
        onClick && "hover:border-line-strong hover:bg-surface-subtle/40 cursor-pointer"
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="text-[11px] font-semibold uppercase tracking-[0.11em] text-muted-ink">
          {label}
        </span>
        {Icon && <Icon className="w-4 h-4 text-muted-ink" />}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="tabular-money text-2xl sm:text-[26px] font-semibold text-ink tracking-tight">
          {value}
        </span>
        {badge && (
          <span
            className={clsx(
              "text-[11px] font-semibold px-2 py-0.5 rounded-md border",
              tone === "saffron"
                ? "bg-[#D96B27]/10 text-[#B85214] dark:text-orange-300 border-[#D96B27]/25"
                : tone === "danger"
                ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
                : "bg-brand/10 text-brand border-brand/25"
            )}
          >
            {badge}
          </span>
        )}
      </div>
      {hint && <p className="text-xs text-muted-ink mt-2 truncate">{hint}</p>}
    </Wrapper>
  );
};

/* ── Semantic Status Pill ────────────────────────────────────────────────── */
const STATUS_STYLES: Record<string, string> = {
  published: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
  active: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
  open: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
  completed: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
  captured: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
  shipped: "bg-teal-500/10 text-teal-800 dark:text-teal-300 border-teal-600/25",
  delivered: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
  verified: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
  credit: "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-600/25",
  fulfilled: "bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-600/25",
  processing: "bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-600/25",
  not_fulfilled: "bg-[#D96B27]/12 text-[#A84812] dark:text-orange-300 border-[#D96B27]/30",
  awaiting: "bg-[#D96B27]/12 text-[#A84812] dark:text-orange-300 border-[#D96B27]/30",
  pending: "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-600/30",
  busy: "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-600/30",
  chilled: "bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-600/25",
  frozen: "bg-indigo-500/10 text-indigo-800 dark:text-indigo-300 border-indigo-600/25",
  ambient: "bg-muted text-muted-ink border-line",
  draft: "bg-muted text-muted-ink border-line",
  paused: "bg-muted text-muted-ink border-line",
  debit: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  canceled: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  cancelled: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  failed: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
};

const STATUS_LABELS: Record<string, string> = {
  not_fulfilled: "Needs Packing",
  fulfilled: "Packed",
  shipped: "Dispatched",
  captured: "Paid",
  awaiting: "Awaiting Payment",
  canceled: "Cancelled",
};

export const StatusPill: React.FC<{
  status?: string | null;
  label?: string;
  className?: string;
}> = ({ status, label, className }) => {
  const key = String(status || "draft").toLowerCase();
  const display = label || STATUS_LABELS[key] || key.replace(/_/g, " ");
  return (
    <span
      className={clsx(
        "inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize whitespace-nowrap",
        STATUS_STYLES[key] || "bg-muted text-muted-ink border-line",
        className
      )}
    >
      {display}
    </span>
  );
};

/* ── Underline Tab Strip ─────────────────────────────────────────────────── */
export const UnderlineTabs: React.FC<{
  tabs: Array<{ id: string; label: string; count?: number }>;
  active: string;
  onChange: (id: string) => void;
}> = ({ tabs, active, onChange }) => (
  <div className="flex items-center gap-1 border-b border-line overflow-x-auto studio-scroll">
    {tabs.map((t) => {
      const isActive = t.id === active;
      return (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          className={clsx(
            "relative px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap inline-flex items-center gap-2 transition-colors border-b-2 -mb-px",
            isActive
              ? "border-brand text-ink"
              : "border-transparent text-muted-ink hover:text-ink"
          )}
        >
          <span>{t.label}</span>
          {t.count !== undefined && (
            <span
              className={clsx(
                "tabular-money text-[10px] px-1.5 py-0.2 rounded",
                isActive ? "bg-brand/12 text-brand" : "bg-muted text-muted-ink"
              )}
            >
              {t.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

/* ── Search Input ────────────────────────────────────────────────────────── */
export const SearchField: React.FC<{
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, placeholder = "Search…", className }) => (
  <div className={clsx("relative", className)}>
    <Search className="w-4 h-4 text-muted-ink absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full h-9 pl-9 pr-8 rounded-lg bg-surface border border-line text-sm text-ink placeholder:text-muted-ink/70 focus:outline-none focus:border-brand transition-colors"
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange("")}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-ink hover:text-ink"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    )}
  </div>
);

/* ── Resilient Image Component ───────────────────────────────────────────── */
export const SafePhoto: React.FC<{
  src?: string | null;
  alt: string;
  className?: string;
}> = ({ src, alt, className }) => {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  if (!src || broken) {
    return (
      <div
        className={clsx(
          "bg-surface-subtle border border-line flex items-center justify-center text-muted-ink/60 shrink-0",
          className
        )}
      >
        <Package className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      onError={() => setBroken(true)}
      className={clsx("object-cover bg-surface-subtle shrink-0", className)}
    />
  );
};

/* ── Slide-Over Right Drawer ─────────────────────────────────────────────── */
export const SlideDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, widthClass = "max-w-lg", children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#09322C]/45 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className={clsx(
          "relative z-10 w-full bg-surface border-l border-line shadow-sheet flex flex-col h-[100dvh]",
          widthClass
        )}
      >
        <div className="px-4 sm:px-6 py-4 border-b border-line flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-base sm:text-lg font-bold text-ink leading-tight truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-muted-ink mt-1">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md border border-line text-muted-ink hover:text-ink hover:bg-surface-subtle transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] studio-scroll">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
};

/* ── Centered Modal Dialog ───────────────────────────────────────────────── */
export const ModalSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidthClass = "max-w-lg", children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#09322C]/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className={clsx(
          "relative z-10 w-full bg-surface border border-line rounded-xl shadow-sheet overflow-hidden max-h-[90dvh] flex flex-col",
          maxWidthClass
        )}
      >
        <div className="px-4 sm:px-6 py-4 border-b border-line flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-base sm:text-lg font-bold text-ink truncate">{title}</h3>
            {subtitle && (
              <p className="text-xs text-muted-ink mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-md border border-line text-muted-ink hover:text-ink hover:bg-surface-subtle shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto studio-scroll">{children}</div>
      </div>
    </div>,
    document.body
  );
};

/* ── Rayvvin Storage Media Library Picker ────────────────────────────────── */
export const MediaLibraryDialog: React.FC<{
  open: boolean;
  onClose: () => void;
  onSelect: (url: string) => void;
  folder?: string;
}> = ({ open, onClose, onSelect, folder = "products" }) => {
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [items, setItems] = useState<Array<{ name: string; url: string }>>([]);

  const loadFiles = async () => {
    setLoading(true);
    try {
      const results: Array<{ name: string; url: string }> = [];
      for (const dir of [folder, ""]) {
        const { data } = await supabase.storage
          .from(MEDIA_BUCKET)
          .list(dir, { limit: 40, sortBy: { column: "created_at", order: "desc" } });
        (data || []).forEach((f) => {
          if (!f.name || f.id === null) return;
          const fullPath = dir ? `${dir}/${f.name}` : f.name;
          const { data: pub } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(fullPath);
          if (pub?.publicUrl && !results.some((r) => r.url === pub.publicUrl)) {
            results.push({ name: f.name, url: pub.publicUrl });
          }
        });
      }
      setItems(results);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) loadFiles();
  }, [open]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadMediaFile(file, folder);
      toast.success("Image uploaded to Rayvvin media storage.");
      onSelect(url);
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Upload failed");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Rayvvin Media Library"
      subtitle="Upload fresh produce & product photos or reuse existing assets from your storage bucket."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <label className="flex items-center justify-center gap-2.5 h-24 rounded-lg border-2 border-dashed border-line-strong hover:border-brand bg-surface-subtle/50 cursor-pointer transition-colors">
          {uploading ? (
            <Loader2 className="w-5 h-5 animate-spin text-brand" />
          ) : (
            <Upload className="w-5 h-5 text-brand" />
          )}
          <div className="text-sm font-semibold text-ink">
            {uploading ? "Compressing & uploading…" : "Click to upload a new photo (JPG, PNG, WEBP)"}
          </div>
          <input
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
            disabled={uploading}
          />
        </label>

        {loading ? (
          <div className="py-10 flex items-center justify-center text-muted-ink text-xs gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading media bucket…
          </div>
        ) : items.length === 0 ? (
          <div className="py-10 text-center text-xs text-muted-ink">
            No existing photos in this folder yet. Upload your first image above.
          </div>
        ) : (
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-72 overflow-y-auto studio-scroll pr-1">
            {items.map((item) => (
              <button
                key={item.url}
                type="button"
                onClick={() => {
                  onSelect(item.url);
                  onClose();
                }}
                className="group relative aspect-square rounded-lg border border-line overflow-hidden bg-surface-subtle hover:border-brand transition-all"
              >
                <img
                  src={item.url}
                  alt={item.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <div className="absolute inset-0 bg-[#09322C]/0 group-hover:bg-[#09322C]/35 flex items-center justify-center transition-colors">
                  <span className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-full bg-white text-[#09322C] flex items-center justify-center shadow">
                    <Check className="w-4 h-4" />
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </ModalSheet>
  );
};

/* ── Empty State & Skeleton Loaders ──────────────────────────────────────── */
export const EmptyPanel: React.FC<{
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon: Icon = ImageIcon, title, description, action }) => (
  <div className="py-14 px-6 text-center bg-surface border border-line rounded-xl rayvvin-grid-bg">
    <div className="w-11 h-11 rounded-lg bg-surface border border-line mx-auto flex items-center justify-center text-brand mb-3 shadow-hairline">
      <Icon className="w-5 h-5" />
    </div>
    <h3 className="font-display text-base font-bold text-ink">{title}</h3>
    <p className="text-xs sm:text-sm text-muted-ink mt-1 max-w-md mx-auto leading-relaxed">
      {description}
    </p>
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </div>
);

export const SkeletonRows: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div className="space-y-2.5">
    {Array.from({ length: rows }).map((_, i) => (
      <div
        key={i}
        className="h-14 rounded-lg bg-surface border border-line animate-pulse"
      />
    ))}
  </div>
);

/* ── Error Boundary ──────────────────────────────────────────────────────── */
export class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string; onGoHome?: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err?.message || "Unexpected rendering issue" };
  }

  componentDidUpdate(prevProps: any) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="max-w-lg mx-auto my-12 bg-surface border border-line rounded-xl p-6 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-[#D96B27] mx-auto" />
          <h2 className="font-display text-lg font-bold text-ink">
            Something went wrong in this view
          </h2>
          <p className="text-xs text-muted-ink">{this.state.message}</p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: "" });
              this.props.onGoHome?.();
            }}
            className="h-9 px-4 rounded-lg bg-brand text-brand-ink text-xs font-semibold"
          >
            Return to Overview
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
