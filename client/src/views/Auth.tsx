import { useState, type FormEvent, type InputHTMLAttributes } from "react";
import { useMutation } from "@tanstack/react-query";
import {
ArrowLeft,
ChevronRight,
Eye,
EyeOff,
Lock,
Mail,
User,
UserPlus,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import type { CurrentUser } from "../lib";
import { useSettings } from "../settings";
import { AdultConfirmationFields, AgeBadge } from "./Terms";
import { TypingCat } from "./TypingCat";

const FIELDS = actionFields<typeof Actions>();

const inputClass =
  "w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-3 pl-11 pr-12 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]";

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  fieldProps,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
  placeholder: string;
  fieldProps: InputHTMLAttributes<HTMLInputElement>;
}) {
  const [visible, setVisible] = useState(false);
  const { t } = useSettings();
  return (
    <div>
      <label htmlFor={id} className="text-sm font-bold text-[var(--text)]">
        {label}
      </label>
      <div className="relative mt-1.5">
        <Lock
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
          size={18}
        />
        <input
          id={id}
          {...fieldProps}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className={inputClass}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t("hidePassword") : t("showPassword")}
          aria-pressed={visible}
          className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full text-[var(--dim)]"
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
    </div>
  );
}

type SocialProvider = "google" | "facebook";

// An account the person has already used for social sign-in on this
// device. Tapping a provider button opens an account chooser — like
// in other apps — listing these accounts; the person just taps one
// and is signed in / registered with that account's e-mail, with no
// typing of a name or an e-mail. An account that is not listed yet is
// added once (name + e-mail of the provider account) and is then
// remembered here for every next time. Only this device remembers
// them (localStorage); nothing about them leaves the phone.
interface SocialAccount {
  name: string;
  email: string;
}

const SOCIAL_ACCOUNTS_KEY = "edie-social-accounts";

function loadSocialAccounts(): Record<SocialProvider, SocialAccount[]> {
  const empty: Record<SocialProvider, SocialAccount[]> = {
    google: [],
    facebook: [],
  };
  try {
    const raw = localStorage.getItem(SOCIAL_ACCOUNTS_KEY);
    if (!raw) return empty;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return empty;
    const rec = parsed as Record<string, unknown>;
    for (const p of ["google", "facebook"] as const) {
      const list = rec[p];
      if (Array.isArray(list)) {
        empty[p] = list.filter(
          (a): a is SocialAccount =>
            !!a &&
            typeof a === "object" &&
            typeof (a as SocialAccount).name === "string" &&
            typeof (a as SocialAccount).email === "string",
        );
      }
    }
    return empty;
  } catch {
    return empty;
  }
}

function saveSocialAccounts(
  all: Record<SocialProvider, SocialAccount[]>,
) {
  try {
    localStorage.setItem(SOCIAL_ACCOUNTS_KEY, JSON.stringify(all));
  } catch {
    // storage unavailable — the chooser simply starts empty next time
  }
}

const ACCOUNT_COLORS = [
  "#1a73e8",
  "#188038",
  "#b06000",
  "#d93025",
  "#9334e6",
  "#e8710a",
];

function accountColor(email: string): string {
  let h = 0;
  for (let i = 0; i < email.length; i++) {
    h = (h * 31 + email.charCodeAt(i)) >>> 0;
  }
  return ACCOUNT_COLORS[h % ACCOUNT_COLORS.length] ?? "#1a73e8";
}

function GoogleIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.27c0-.85-.08-1.66-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.4 3.58v2.97h3.88c2.27-2.09 3.57-5.17 3.57-8.74z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-2.97c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.07A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.32A7.2 7.2 0 0 1 4.91 12c0-.81.14-1.59.38-2.32V6.61H1.28a12 12 0 0 0 0 10.78l4.01-3.07z"
      />
      <path
        fill="#EA4335"
        d="M12 4.73c1.76 0 3.34.61 4.58 1.8l3.44-3.44A11.98 11.98 0 0 0 12 0 12 12 0 0 0 1.28 6.61l4.01 3.07C6.23 6.84 8.88 4.73 12 4.73z"
      />
    </svg>
  );
}

function FacebookIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#ffffff"
        d="M13.5 21.9v-7.1h2.38l.36-2.77H13.5V10.26c0-.8.22-1.35 1.37-1.35h1.47V6.44c-.25-.03-1.13-.11-2.14-.11-2.12 0-3.57 1.29-3.57 3.67v2.03H8.25v2.77h2.38v7.1a10 10 0 0 0 2.87 0z"
      />
    </svg>
  );
}

export function AuthScreen({
  onSignedIn,
}: {
  // isNewAccount is true only when this sign-in just created the
  // account (e-mail registration, or a brand-new social account):
  // the app then opens the virtual ATM setup full-screen, as every
  // new user sets up their bank account and ATM PIN at registration.
  onSignedIn: (token: string, user: CurrentUser, isNewAccount?: boolean) => void;
}) {
  const { t, tu } = useSettings();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // 18+ confirmation (registration is adults-only by law).
  const [dob, setDob] = useState("");
  const [adult, setAdult] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState("");
  // Social sign-in (Google / Facebook): which provider's panel is
  // open, and its step — "choose" = the account chooser (tap one of
  // the accounts used on this device), "add" = add an account that is
  // not listed yet (once only), "adult" = the 18+ confirmation a
  // brand-new account needs first, exactly like e-mail registration.
  const [socialProvider, setSocialProvider] = useState<SocialProvider | null>(
    null,
  );
  const [socialStep, setSocialStep] = useState<"choose" | "add" | "adult">(
    "choose",
  );
  const [socialAccounts, setSocialAccounts] = useState<
    Record<SocialProvider, SocialAccount[]>
  >({ google: [], facebook: [] });
  const [socialName, setSocialName] = useState("");
  const [socialEmail, setSocialEmail] = useState("");
  const [socialDob, setSocialDob] = useState("");
  const [socialAdult, setSocialAdult] = useState(false);
  const [socialTerms, setSocialTerms] = useState(false);
  const [socialError, setSocialError] = useState("");

  const login = useMutation({
    mutationFn: async () => await api.login({ email, password }),
    onSuccess: (res) => onSignedIn(res.token, res.user),
    onError: (e) => setError(e.message),
  });

  const register = useMutation({
    mutationFn: async () =>
      await api.register({
        name: name.trim(),
        email,
        password,
        dateOfBirth: dob,
        adultConfirmed: adult,
        termsAccepted,
      }),
    onSuccess: (res) => onSignedIn(res.token, res.user, true),
    onError: (e) => setError(e.message),
  });

  // Both helpers write localStorage DIRECTLY (not inside a state
  // updater): a successful sign-in unmounts this screen in the same
  // moment, so an updater side effect could be dropped before it ran
  // and the account would never be remembered.
  const rememberAccount = (
    provider: SocialProvider,
    name: string,
    email: string,
  ) => {
    const all = loadSocialAccounts();
    const list = all[provider].filter(
      (a) => a.email.toLowerCase() !== email.toLowerCase(),
    );
    const next = { ...all, [provider]: [{ name, email }, ...list] };
    saveSocialAccounts(next);
    setSocialAccounts(next);
  };

  const forgetAccount = (provider: SocialProvider, email: string) => {
    const all = loadSocialAccounts();
    const next = {
      ...all,
      [provider]: all[provider].filter((a) => a.email !== email),
    };
    saveSocialAccounts(next);
    setSocialAccounts(next);
  };

  const socialAuth = useMutation({
    mutationFn: async (args: {
      provider: SocialProvider;
      name: string;
      email: string;
      withAdult: boolean;
    }) =>
      await api.socialAuth({
        provider: args.provider,
        name: args.name,
        email: args.email,
        ...(args.withAdult
          ? {
              dateOfBirth: socialDob,
              adultConfirmed: socialAdult,
              termsAccepted: socialTerms,
            }
          : {}),
      }),
    onSuccess: (res, vars) => {
      if (res.status === "signed_in" && res.token && res.user) {
        // Remember the account on this device, so next time it is
        // right there in the chooser — one tap, no typing.
        rememberAccount(vars.provider, vars.name, vars.email);
        setSocialProvider(null);
        // withAdult is sent only for a brand-new account (the second
        // step after needs_adult_confirmation), so it marks a fresh
        // registration — the ATM setup opens for it.
        onSignedIn(res.token, res.user, vars.withAdult);
      } else {
        // Brand-new account: collect the 18+ confirmation first.
        setSocialStep("adult");
        setSocialError("");
      }
    },
    onError: (e) => setSocialError(e.message),
  });

  const openSocial = (provider: SocialProvider) => {
    setSocialAccounts(loadSocialAccounts());
    setSocialProvider(provider);
    setSocialStep("choose");
    setSocialError("");
    setSocialName("");
    setSocialEmail("");
    setSocialDob("");
    setSocialAdult(false);
    setSocialTerms(false);
  };

  // One tap on an account in the chooser: sign in (or start the
  // registration) with that account — no name or e-mail typing.
  const pickAccount = (acc: SocialAccount) => {
    if (!socialProvider || socialAuth.isPending) return;
    setSocialError("");
    setSocialName(acc.name);
    setSocialEmail(acc.email);
    socialAuth.mutate({
      provider: socialProvider,
      name: acc.name,
      email: acc.email,
      withAdult: false,
    });
  };

  const submitAdd = () => {
    if (!socialProvider) return;
    setSocialError("");
    if (!socialName.trim()) {
      setSocialError(tu("authErrName"));
      return;
    }
    if (!socialEmail.trim()) {
      setSocialError(tu("authErrEmailEmpty"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(socialEmail.trim())) {
      setSocialError(tu("authErrEmail"));
      return;
    }
    socialAuth.mutate({
      provider: socialProvider,
      name: socialName.trim(),
      email: socialEmail.trim(),
      withAdult: false,
    });
  };

  const submitAdult = () => {
    if (!socialProvider) return;
    setSocialError("");
    if (!socialDob) {
      setSocialError(tu("authErrDob"));
      return;
    }
    if (!socialAdult) {
      setSocialError(tu("authErrAdult"));
      return;
    }
    if (!socialTerms) {
      setSocialError(tu("authErrTerms"));
      return;
    }
    socialAuth.mutate({
      provider: socialProvider,
      name: socialName.trim(),
      email: socialEmail.trim(),
      withAdult: true,
    });
  };

  const pending = login.isPending || register.isPending;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (mode === "register" && !name.trim()) {
      setError(tu("authErrName"));
      return;
    }
    if (!email.trim()) {
      setError(tu("authErrEmailEmpty"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(tu("authErrEmail"));
      return;
    }
    if (
      mode === "register" &&
      (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
    ) {
      setError(tu("authErrPassword"));
      return;
    }
    if (mode === "register") {
      if (!dob) {
        setError(tu("authErrDob"));
        return;
      }
      if (!adult) {
        setError(tu("authErrAdult"));
        return;
      }
      if (!termsAccepted) {
        setError(tu("authErrTerms"));
        return;
      }
    }
    if (!password) {
      setError(tu("authErrPasswordEmpty"));
      return;
    }
    if (mode === "register") register.mutate();
    else login.mutate();
  };

  const switchMode = (m: "login" | "register") => {
    setMode(m);
    setError("");
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10">
      <div className="text-center">
        <div className="flex justify-center">
          <TypingCat size={168} className="drop-shadow-lg" />
        </div>
        <p className="mt-4 flex justify-center">
          <span
            className="rounded-full px-6 py-2 text-3xl font-black tracking-tight text-white shadow-md"
            style={{ background: "var(--accent)" }}
          >
            Ediechatt
          </span>
        </p>
        <h1 className="mt-2 text-2xl font-black text-[var(--text)]">
          {mode === "login" ? t("welcomeBack") : t("createAccountTitle")}
        </h1>
        <p className="mt-1 text-[var(--dim)]">
          {mode === "login" ? t("loginSubtitle") : t("registerSubtitle")}
        </p>
        <p className="mt-3 flex items-center justify-center gap-2">
          <AgeBadge />
          <span className="text-sm font-extrabold text-[var(--text)]">
            {t("age18Only")}
          </span>
        </p>
      </div>

      <div
        className="glass mt-6 grid grid-cols-2 gap-1 rounded-full p-1"
        role="tablist"
        aria-label={tu("authAria")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "login"}
          onClick={() => switchMode("login")}
          className={`rounded-full py-2 font-extrabold ${
            mode === "login"
              ? "bg-[var(--surface)] text-[var(--text)] shadow"
              : "text-[var(--dim)]"
          }`}
        >
          {t("loginTab")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "register"}
          onClick={() => switchMode("register")}
          className={`rounded-full py-2 font-extrabold ${
            mode === "register"
              ? "bg-[var(--surface)] text-[var(--text)] shadow"
              : "text-[var(--dim)]"
          }`}
        >
          {t("registerTab")}
        </button>
      </div>

      <form
        onSubmit={submit}
        className="glass mt-4 rounded-[28px] p-5 shadow-sm"
      >
        <div className="flex flex-col gap-4">
          {mode === "register" && (
            <div>
              <label
                htmlFor="auth-name"
                className="text-sm font-bold text-[var(--text)]"
              >
                {t("nameLabel")}
              </label>
              <div className="relative mt-1.5">
                <User
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
                  size={18}
                />
                <input
                  id="auth-name"
                  {...FIELDS.register.name}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  placeholder={tu("authNamePh")}
                  className={inputClass}
                  style={{ paddingRight: "0.75rem" }}
                />
              </div>
            </div>
          )}
          <div>
            <label
              htmlFor="auth-email"
              className="text-sm font-bold text-[var(--text)]"
            >
              {t("emailLabel")}
            </label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
                size={18}
              />
              {mode === "register" ? (
                <input
                  id="auth-email"
                  {...FIELDS.register.email}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder={tu("authEmailPh")}
                  className={inputClass}
                  style={{ paddingRight: "0.75rem" }}
                />
              ) : (
                <input
                  id="auth-email"
                  {...FIELDS.login.email}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder={tu("authEmailPh")}
                  className={inputClass}
                  style={{ paddingRight: "0.75rem" }}
                />
              )}
            </div>
          </div>
          <PasswordField
            id="auth-password"
            label={t("passwordLabel")}
            value={password}
            onChange={setPassword}
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            placeholder={
              mode === "register" ? tu("authPwPhRegister") : tu("authPwPhLogin")
            }
            fieldProps={
              mode === "register"
                ? { ...FIELDS.register.password }
                : { ...FIELDS.login.password }
            }
          />
          {mode === "register" && (
            <AdultConfirmationFields
              dob={dob}
              setDob={setDob}
              adult={adult}
              setAdult={setAdult}
              terms={termsAccepted}
              setTerms={setTermsAccepted}
              dobFieldProps={{ ...FIELDS.register.dateOfBirth }}
            />
          )}
        </div>

        {error && (
          <p className="mt-4 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="mt-5 w-full rounded-full py-3 text-lg font-black text-white shadow-md disabled:opacity-60"
          style={{
            background:
              "linear-gradient(135deg,var(--accent),var(--accent-deep))",
          }}
        >
          {pending
            ? t("working")
            : mode === "login"
              ? t("loginBtn")
              : t("registerBtn")}
        </button>
        <p className="mt-3 text-center text-sm text-[var(--dim)]">
          {mode === "login" ? (
            <>
              {t("noAccount")}{" "}
              <button
                type="button"
                onClick={() => switchMode("register")}
                className="font-extrabold text-[var(--accent)]"
              >
                {t("registerBtn")}
              </button>
            </>
          ) : (
            <>
              {t("haveAccount")}{" "}
              <button
                type="button"
                onClick={() => switchMode("login")}
                className="font-extrabold text-[var(--accent)]"
              >
                {t("loginBtn")}
              </button>
            </>
          )}
        </p>

        <div className="mt-5 flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-[var(--border)]" />
          <span className="text-sm font-bold text-[var(--dim)]">
            {tu("socialOr")}
          </span>
          <span className="h-px flex-1 bg-[var(--border)]" />
        </div>
        <div className="mt-4 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => openSocial("google")}
            className="flex w-full items-center justify-center gap-2.5 rounded-full border border-[var(--border)] bg-white py-3 font-extrabold text-[#1f1f1f] shadow-sm"
          >
            <GoogleIcon />
            {tu("socialGoogle")}
          </button>
          <button
            type="button"
            onClick={() => openSocial("facebook")}
            className="flex w-full items-center justify-center gap-2.5 rounded-full py-3 font-extrabold text-white shadow-sm"
            style={{ background: "#1877F2" }}
          >
            <FacebookIcon />
            {tu("socialFacebook")}
          </button>
        </div>
      </form>

      {socialProvider && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={
            socialProvider === "google"
              ? tu("socialGoogle")
              : tu("socialFacebook")
          }
          onClick={() => setSocialProvider(null)}
        >
          <div
            className="glass max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 shadow-xl pb-safe sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm"
                style={{
                  background:
                    socialProvider === "google" ? "#ffffff" : "#1877F2",
                  border:
                    socialProvider === "google"
                      ? "1px solid var(--border)"
                      : undefined,
                }}
              >
                {socialProvider === "google" ? (
                  <GoogleIcon size={22} />
                ) : (
                  <FacebookIcon size={22} />
                )}
              </span>
              <h2 className="min-w-0 flex-1 text-lg font-black text-[var(--text)]">
                {socialProvider === "google"
                  ? tu("socialGoogle")
                  : tu("socialFacebook")}
              </h2>
              <button
                type="button"
                onClick={() => setSocialProvider(null)}
                aria-label={t("close")}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={19} />
              </button>
            </div>

            {socialStep === "choose" && (
              <>
                <h3 className="mt-4 text-center text-xl font-black text-[var(--text)]">
                  {tu("socialChooseAccount")}
                </h3>
                <p className="mt-0.5 text-center text-sm font-semibold text-[var(--dim)]">
                  {tu("socialChooseSub")}
                </p>
                <p className="mt-3 text-center text-sm font-semibold leading-relaxed text-[var(--dim)]">
                  {tu("socialNote", {
                    provider:
                      socialProvider === "google" ? "Google" : "Facebook",
                  })}
                </p>
                <div className="mt-4 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)]">
                  {socialAccounts[socialProvider].map((acc) => (
                    <div
                      key={acc.email}
                      className="flex items-center border-b border-[var(--border)] last:border-b-0"
                    >
                      <button
                        type="button"
                        onClick={() => pickAccount(acc)}
                        disabled={socialAuth.isPending}
                        className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left disabled:opacity-60"
                      >
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-black text-white"
                          style={{ background: accountColor(acc.email) }}
                          aria-hidden="true"
                        >
                          {(acc.name.trim().charAt(0) || "?").toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-extrabold text-[var(--text)]">
                            {acc.name}
                          </span>
                          <span className="block truncate text-sm font-semibold text-[var(--dim)]">
                            {acc.email}
                          </span>
                        </span>
                        <ChevronRight
                          size={19}
                          className="shrink-0 text-[var(--dim)]"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          forgetAccount(socialProvider, acc.email)
                        }
                        disabled={socialAuth.isPending}
                        aria-label={tu("socialRemoveAccount", {
                          email: acc.email,
                        })}
                        className="mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] disabled:opacity-60"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setSocialError("");
                      setSocialStep("add");
                    }}
                    disabled={socialAuth.isPending}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left disabled:opacity-60"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]">
                      <UserPlus size={19} />
                    </span>
                    <span className="min-w-0 flex-1 font-extrabold text-[var(--text)]">
                      {tu("socialUseAnother")}
                    </span>
                    <ChevronRight
                      size={19}
                      className="shrink-0 text-[var(--dim)]"
                    />
                  </button>
                </div>
                {socialAuth.isPending && (
                  <p className="mt-3 text-center text-sm font-bold text-[var(--dim)]">
                    {t("working")}
                  </p>
                )}
              </>
            )}

            {socialStep === "add" && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSocialError("");
                    setSocialStep("choose");
                  }}
                  className="mt-3 flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
                >
                  <ArrowLeft size={17} />
                  {tu("back")}
                </button>
                <p className="mt-2 text-sm font-semibold leading-relaxed text-[var(--dim)]">
                  {tu("socialOtherNote")}
                </p>
                <div className="mt-4 flex flex-col gap-4">
                  <div>
                    <label
                      htmlFor="social-name"
                      className="text-sm font-bold text-[var(--text)]"
                    >
                      {t("nameLabel")}
                    </label>
                    <div className="relative mt-1.5">
                      <User
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
                        size={18}
                      />
                      <input
                        id="social-name"
                        {...FIELDS.socialAuth.name}
                        type="text"
                        value={socialName}
                        onChange={(e) => setSocialName(e.target.value)}
                        autoComplete="name"
                        placeholder={tu("authNamePh")}
                        className={inputClass}
                        style={{ paddingRight: "0.75rem" }}
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="social-email"
                      className="text-sm font-bold text-[var(--text)]"
                    >
                      {t("emailLabel")}
                    </label>
                    <div className="relative mt-1.5">
                      <Mail
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]"
                        size={18}
                      />
                      <input
                        id="social-email"
                        {...FIELDS.socialAuth.email}
                        type="email"
                        value={socialEmail}
                        onChange={(e) => setSocialEmail(e.target.value)}
                        autoComplete="email"
                        placeholder={tu("authEmailPh")}
                        className={inputClass}
                        style={{ paddingRight: "0.75rem" }}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {socialStep === "adult" && (
              <>
                <p className="mt-4 text-sm font-bold text-[var(--dim)]">
                  {tu("socialSelectedAccount")}
                </p>
                <div className="mt-1.5 flex items-center gap-3 rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-black text-white"
                    style={{ background: accountColor(socialEmail) }}
                    aria-hidden="true"
                  >
                    {(socialName.trim().charAt(0) || "?").toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-extrabold text-[var(--text)]">
                      {socialName}
                    </span>
                    <span className="block truncate text-sm font-semibold text-[var(--dim)]">
                      {socialEmail}
                    </span>
                  </span>
                </div>
                <p className="mt-3 text-sm font-semibold leading-relaxed text-[var(--dim)]">
                  {tu("socialNewAccount", {
                    provider:
                      socialProvider === "google" ? "Google" : "Facebook",
                  })}
                </p>
                <div className="mt-4">
                  <AdultConfirmationFields
                    idPrefix="social"
                    dob={socialDob}
                    setDob={setSocialDob}
                    adult={socialAdult}
                    setAdult={setSocialAdult}
                    terms={socialTerms}
                    setTerms={setSocialTerms}
                    dobFieldProps={{ ...FIELDS.socialAuth.dateOfBirth }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSocialError("");
                    setSocialStep("choose");
                  }}
                  className="mt-4 flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
                >
                  <ArrowLeft size={17} />
                  {tu("back")}
                </button>
              </>
            )}

            {socialError && (
              <p className="mt-4 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {socialError}
              </p>
            )}

            {socialStep !== "choose" && (
              <button
                type="button"
                onClick={socialStep === "adult" ? submitAdult : submitAdd}
                disabled={socialAuth.isPending}
                className="mt-5 w-full rounded-full py-3 text-lg font-black text-white shadow-md disabled:opacity-60"
                style={{
                  background:
                    "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                }}
              >
                {socialAuth.isPending
                  ? t("working")
                  : socialStep === "adult"
                    ? tu("socialCreateBtn")
                    : tu("socialContinue")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
