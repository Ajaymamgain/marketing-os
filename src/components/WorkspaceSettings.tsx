import React, { useEffect, useState } from "react";
import { Building2, Check, ArrowRight, ShieldCheck, Users } from "lucide-react";
import "./workspace-settings.css";

type Role = "owner" | "admin" | "member";
type Person = { id: string; email: string; role: Role; expiresAt?: string };
type Team = Person & {
  tenant: string;
  memberships: { id: string; name: string; role: Role }[];
  members?: Person[];
  pending?: Person[];
};
export const workspaceKey = document.querySelector<HTMLMetaElement>(
  'meta[name="dm-workspace"]',
)?.content;
const sample: Team = {
  id: "1",
  tenant: "demo",
  email: "alex@example.com",
  role: "owner",
  memberships: [{ id: "demo", name: "Sample workspace", role: "owner" }],
  members: [
    { id: "1", email: "alex@example.com", role: "owner" },
    { id: "2", email: "sam@example.com", role: "admin" },
    { id: "3", email: "lee@example.com", role: "member" },
  ],
  pending: [],
};
async function access(body?: object) {
  const response = await fetch("/v1/workspace-access", {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      "X-DM-Workspace": workspaceKey || "",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (response.status === 401) {
    location.replace("/login?next=%2Fworkspace");
    throw Error("Sign in again.");
  }
  const result = await response.json();
  if (!response.ok)
    throw Error(result.error || "Access unavailable. Reload the workspace.");
  return result;
}
export function WorkspaceSettings({ demo = false }: { demo?: boolean }) {
  const [team, set] = useState<Team | undefined>(demo ? sample : undefined);
  const [busy, wait] = useState(false),
    [message, tell] = useState(""),
    [error, fail] = useState(""),
    [link, share] = useState("");
  async function update(body?: object, confirmation?: string) {
    if (
      demo ||
      busy ||
      !workspaceKey ||
      (confirmation && !window.confirm(confirmation))
    )
      return;
    wait(true);
    tell("");
    fail("");
    share("");
    try {
      if (body) {
        const result = await access(body);
        if (result.link) share(result.link);
        if ("action" in body && body.action === "switch") {
          try {
            localStorage.setItem("dm:changed", String(Date.now()));
          } catch {}
          location.replace("/workspace#access");
          // Force a fresh document even when already on the access route.
          location.reload();
          return;
        }
      }
      set(await access());
      if (body) tell("Workspace access updated.");
    } catch (e) {
      fail(e instanceof Error ? e.message : "Unable to verify permissions.");
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void update();
  }, []);
  const current = team?.memberships.find((m) => m.id === team.tenant);
  const disabled = demo || busy;
  return (
    <div className="team-settings" aria-busy={busy}>
      <header className="dm-page-heading">
        <div>
          <h1>Workspace access</h1>
          <p>{team?.email || "Checking membership…"}</p>
        </div>
        {!demo && (
          <button
            className="dm-button"
            disabled={busy}
            onClick={() => update()}
          >
            Refresh
          </button>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {team && (
        <>
          <section>
            <h2>
              <Building2 size={17} /> Your workspaces
            </h2>
            {team.memberships.map((m) => (
              <div className="ts-row" key={m.id}>
                <strong>{m.name}</strong>
                <span className="ts-role">{m.role}</span>
                {m.id === team.tenant ? (
                  <span className="ts-current">
                    <Check size={15} />
                    Current
                  </span>
                ) : (
                  <button
                    className="dm-button"
                    disabled={disabled}
                    onClick={() =>
                      update(
                        { action: "switch", id: m.id },
                        "Switch to " +
                          m.name +
                          " in all tabs for this browser profile? Unsaved changes will be lost.",
                      )
                    }
                  >
                    Switch <ArrowRight size={14} />
                  </button>
                )}
              </div>
            ))}
            <p>
              Only workspaces linked to this sign-in appear here. Connections,
              playbooks and automation stay with each workspace.
            </p>
          </section>
          <section>
            <h2>
              <ShieldCheck size={17} /> Permissions
            </h2>
            {Object.entries({
              owner: "Manage connections, automation and team roles.",
              admin: "Invite teammates and manage operational tasks.",
              member: "View workspace data and follow playbook activity.",
            }).map(([role, copy]) => (
              <div className="ts-row" key={role}>
                <b className="ts-role">{role}</b>
                <span>{copy}</span>
                {role === team.role && <small>Your role</small>}
              </div>
            ))}
          </section>
          {team.role !== "member" && (
            <section>
              <h2>
                <Users size={17} /> Team · {current?.name}
              </h2>
              {!team.members ? (
                <p role="alert">Team unavailable. Refresh to try again.</p>
              ) : (
                <>
                  {!demo && (
                    <form
                      className="ts-row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const data = new FormData(e.currentTarget);
                        void update(
                          {
                            action: "invite",
                            email: data.get("email"),
                            role: data.get("role"),
                          },
                          "Create a " +
                            data.get("role") +
                            " invitation for " +
                            data.get("email") +
                            " in " +
                            current?.name +
                            "? This replaces any pending invitation for that email.",
                        );
                      }}
                    >
                      <input
                        required
                        className="dm-input"
                        name="email"
                        type="email"
                        aria-label="Work email"
                        placeholder="Work email"
                        maxLength={254}
                      />
                      <select
                        className="dm-input"
                        name="role"
                        aria-label="Invitation role"
                      >
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                      <button
                        className="dm-button dm-button-primary"
                        disabled={disabled}
                      >
                        Create invite link
                      </button>
                    </form>
                  )}
                  {link && (
                    <div>
                      <p>
                        Share privately with the invited teammate. The link
                        expires in seven days. No email was sent.
                      </p>
                      <input
                        readOnly
                        className="dm-input"
                        value={link}
                        aria-label="Private invitation link"
                        onFocus={(e) => e.target.select()}
                      />
                      <button className="dm-button" onClick={() => share("")}>
                        Hide link
                      </button>
                    </div>
                  )}
                  {team.members.map((m) => (
                    <div className="ts-row" key={m.id}>
                      <strong>
                        {m.email}
                        {m.id === team.id ? " (you)" : ""}
                      </strong>
                      {team.role === "owner" &&
                      m.role !== "owner" &&
                      m.id !== team.id &&
                      !demo ? (
                        <>
                          <select
                            aria-label={"Role for " + m.email}
                            className="dm-input"
                            value={m.role}
                            disabled={disabled}
                            onChange={(e) =>
                              update(
                                {
                                  action: "role",
                                  id: m.id,
                                  role: e.target.value,
                                  previous: m.role,
                                },
                                "Change " +
                                  m.email +
                                  " to " +
                                  e.target.value +
                                  " in " +
                                  current?.name +
                                  "?",
                              )
                            }
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                          </select>
                          <button
                            className="dm-button"
                            disabled={disabled}
                            onClick={() =>
                              update(
                                {
                                  action: "remove",
                                  id: m.id,
                                  previous: m.role,
                                },
                                "Remove " +
                                  m.email +
                                  " from " +
                                  current?.name +
                                  " and end their sessions here?",
                              )
                            }
                          >
                            Remove
                          </button>
                        </>
                      ) : (
                        <span className="ts-role">{m.role}</span>
                      )}
                    </div>
                  ))}
                  {!!team.pending?.length && <h3>Pending invitations</h3>}
                  {team.pending?.map((m) => (
                    <div className="ts-row" key={m.id}>
                      <strong>{m.email}</strong>
                      <span>
                        {m.role} · Expires{" "}
                        {new Date(m.expiresAt!).toLocaleDateString()}
                      </span>
                      <button
                        disabled={disabled}
                        className="dm-button"
                        onClick={() =>
                          update(
                            { action: "revoke", id: m.id },
                            "Revoke invitation for " + m.email + "?",
                          )
                        }
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </>
              )}
            </section>
          )}
          {!demo && <a href="/login?next=%2Fworkspace">Account and sign-in</a>}
        </>
      )}
    </div>
  );
}
