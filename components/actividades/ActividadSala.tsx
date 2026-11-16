'use client';

import { useEffect, useMemo, useState } from 'react';
import { actividadCopy, formatActividadWhen } from '@/lib/actividades/copy';
import type { ActivityKind, ActivityStatus, GeoStatus, ParticipantState } from '@/lib/actividades/types';
import type { ProjectSex } from '@/lib/project-sex';
import { ActividadFrame, ActividadMeta } from './ActividadFrame';
import { captureGeo, readDeviceId } from './geo-client';
import { SignaturePad } from './SignaturePad';

type RosterPerson = {
  id: string;
  name: string;
  organization: string;
  locality: string;
  state: ParticipantState;
};

type SalaActivity = {
  kind: ActivityKind;
  title: string;
  projectLabel: string;
  place: string;
  startsAt: string;
  status: ActivityStatus;
  checkInOpen: boolean;
  presentCount: number;
  listCount: number;
  roster: RosterPerson[];
};

type Step = 'pick' | 'walkin' | 'sign';

type WalkInForm = {
  name: string;
  sex: '' | ProjectSex;
  age: string;
  locality: string;
  phone: string;
  documentId: string;
  organization: string;
};

const emptyWalkIn = (): WalkInForm => ({
  name: '',
  sex: '',
  age: '',
  locality: '',
  phone: '',
  documentId: '',
  organization: '',
});

export function ActividadSala({ locale, code }: { locale: string; code: string }) {
  const t = actividadCopy(locale);
  const [activity, setActivity] = useState<SalaActivity | null>(null);
  const [missing, setMissing] = useState(false);
  const [step, setStep] = useState<Step>('pick');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<RosterPerson | null>(null);
  const [walkIn, setWalkIn] = useState<WalkInForm>(emptyWalkIn());
  const [signature, setSignature] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{
    name: string;
    already: boolean;
    geoStatus: GeoStatus | null;
  } | null>(null);

  const copy =
    locale === 'pt-BR'
      ? {
          eyebrow: 'Validação na sala',
          lead: 'Busque seu nome na lista ou entre como visitante. Sem senha: só assine na tela.',
          search: 'Buscar meu nome',
          empty: 'Nenhum nome com esse filtro. Se não estiver na lista, registre-se abaixo.',
          notInList: 'Não estou na lista',
          backList: 'Voltar à lista',
          walkInTitle: 'Dados para a lista',
          signAs: (name: string) => `Assine como ${name}`,
          signLabel: 'Assinatura',
          clearSign: 'Limpar',
          submit: 'Confirmar presença',
          closed: 'Esta atividade já está fechada.',
          ok: 'Presença registrada',
          already: 'Você já tinha validado nesta atividade.',
          alreadyBadge: 'Já presente',
        }
      : locale === 'en'
        ? {
            eyebrow: 'Room check-in',
            lead: 'Find your name on the list or join as a walk-in. No password — just sign on the screen.',
            search: 'Search my name',
            empty: 'No matching names. If you are not on the list, register below.',
            notInList: 'I am not on the list',
            backList: 'Back to list',
            walkInTitle: 'Details for the roster',
            signAs: (name: string) => `Sign as ${name}`,
            signLabel: 'Signature',
            clearSign: 'Clear',
            submit: 'Confirm attendance',
            closed: 'This activity is already closed.',
            ok: 'Attendance recorded',
            already: 'You had already checked in to this activity.',
            alreadyBadge: 'Already present',
          }
        : {
            eyebrow: 'Validación en la sala',
            lead: 'Busca tu nombre en la lista o entra como visitante. Sin contraseña: solo firma en la pantalla.',
            search: 'Buscar mi nombre',
            empty: 'Ningún nombre con ese filtro. Si no estás en la lista, regístrate abajo.',
            notInList: 'No estoy en la lista',
            backList: 'Volver a la lista',
            walkInTitle: 'Datos para la lista',
            signAs: (name: string) => `Firma como ${name}`,
            signLabel: 'Firma',
            clearSign: 'Borrar',
            submit: 'Confirmar presencia',
            closed: 'Esta actividad ya está cerrada.',
            ok: 'Presencia registrada',
            already: 'Ya habías validado en esta actividad.',
            alreadyBadge: 'Ya presente',
          };

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch(`/api/actividad/invite/${encodeURIComponent(code)}/checkin`, { cache: 'no-store' });
      const data = (await res.json()) as { ok?: boolean; activity?: SalaActivity };
      if (cancelled) return;
      if (!res.ok || !data.activity) {
        setMissing(true);
        return;
      }
      setActivity({
        ...data.activity,
        roster: Array.isArray(data.activity.roster) ? data.activity.roster : [],
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [code]);

  const filtered = useMemo(() => {
    const roster = activity?.roster || [];
    const q = query.trim().toLowerCase();
    if (!q) return roster.slice(0, 40);
    return roster.filter((person) => `${person.name} ${person.organization} ${person.locality}`.toLowerCase().includes(q)).slice(0, 40);
  }, [activity?.roster, query]);

  function goSignFromList(person: RosterPerson) {
    if (person.state === 'presente') {
      setDone({ name: person.name, already: true, geoStatus: null });
      return;
    }
    setSelected(person);
    setWalkIn(emptyWalkIn());
    setSignature(null);
    setError('');
    setStep('sign');
  }

  function goWalkIn() {
    setSelected(null);
    setSignature(null);
    setError('');
    setStep('walkin');
  }

  function continueWalkIn(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    if (walkIn.name.trim().length < 2) {
      setError(t.name);
      return;
    }
    if (!walkIn.sex) {
      setError(t.sex);
      return;
    }
    if (!walkIn.age.trim()) {
      setError(t.age);
      return;
    }
    if (walkIn.locality.trim().length < 2) {
      setError(t.locality);
      return;
    }
    setStep('sign');
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!signature) {
      setError(copy.signLabel);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const geo = await captureGeo();
      const body: Record<string, unknown> = {
        signature,
        geo,
        deviceId: readDeviceId(),
      };
      if (selected) {
        body.participantId = selected.id;
      } else {
        body.person = {
          name: walkIn.name,
          sex: walkIn.sex,
          age: walkIn.age,
          locality: walkIn.locality,
          phone: walkIn.phone,
          documentId: walkIn.documentId,
          organization: walkIn.organization,
        };
      }
      const res = await fetch(`/api/actividad/invite/${encodeURIComponent(code)}/checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        already?: boolean;
        participant?: { name?: string; state?: ParticipantState; geoStatus?: GeoStatus | null };
      };
      if (!res.ok || !data.ok || !data.participant?.name) {
        setError(data.message || t.notFound);
        return;
      }
      setDone({
        name: data.participant.name,
        already: Boolean(data.already),
        geoStatus: data.participant.geoStatus || null,
      });
    } catch {
      setError(t.notFound);
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <ActividadFrame>
        <p className="text-sm leading-6 text-[#071F5E]">{t.notFound}</p>
      </ActividadFrame>
    );
  }

  if (!activity) {
    return (
      <ActividadFrame>
        <p className="text-sm text-[#071F5E]/70">{t.loading}</p>
      </ActividadFrame>
    );
  }

  const geoNote =
    done?.geoStatus === 'lejos' ? t.lejos : done?.geoStatus === 'sin_gps' ? t.sinGps : t.geoOk;
  const signerName = selected?.name || walkIn.name.trim();
  const inputClass =
    'mt-1 min-h-12 w-full rounded-xl border border-[#071F5E]/15 px-3 text-base font-normal outline-none focus:border-[#009179]';

  return (
    <ActividadFrame>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#009179]">{copy.eyebrow}</p>
      <h1 className="mt-2 text-2xl font-bold text-[#071F5E]">{activity.title}</h1>
      <ActividadMeta
        placeLabel={t.place}
        whenLabel={t.when}
        projectLabel={t.project}
        place={activity.place}
        when={formatActividadWhen(activity.startsAt, locale)}
        project={activity.projectLabel}
      />

      {done ? (
        <div className="mt-5 rounded-2xl bg-[#E7F6EC] px-4 py-4 text-[#1D6359]">
          <p className="text-lg font-bold">{copy.ok}</p>
          <p className="mt-1 text-sm leading-6">{done.already ? copy.already : geoNote}</p>
          <p className="mt-2 text-sm font-semibold">{done.name}</p>
          <p className="mt-3 text-sm">{t.backHint}</p>
        </div>
      ) : null}

      {!done && !activity.checkInOpen ? <p className="mt-5 text-sm leading-6">{copy.closed}</p> : null}

      {!done && activity.checkInOpen && step === 'pick' ? (
        <div className="mt-5 space-y-3">
          <p className="text-sm leading-6 text-[#1E1E1E]/75">{copy.lead}</p>
          <label className="block text-sm font-semibold text-[#071F5E]">
            {copy.search}
            <input
              className={inputClass}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              autoFocus
            />
          </label>
          <ul className="max-h-64 overflow-y-auto rounded-xl border border-[#071F5E]/10">
            {filtered.length === 0 ? (
              <li className="p-3 text-sm text-[#1E1E1E]/55">{copy.empty}</li>
            ) : (
              filtered.map((person) => (
                <li key={person.id} className="border-b border-[#071F5E]/8 last:border-0">
                  <button
                    type="button"
                    onClick={() => goSignFromList(person)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-3 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold text-[#071F5E]">{person.name}</span>
                      {(person.organization || person.locality) && (
                        <span className="block truncate text-xs text-[#1E1E1E]/55">
                          {[person.organization, person.locality].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                    {person.state === 'presente' ? (
                      <span className="shrink-0 rounded-full bg-[#E7F6EC] px-2 py-0.5 text-[10px] font-bold uppercase text-[#1D6359]">
                        {copy.alreadyBadge}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))
            )}
          </ul>
          <button
            type="button"
            onClick={goWalkIn}
            className="min-h-12 w-full rounded-2xl border border-[#071F5E]/20 text-sm font-semibold text-[#071F5E]"
          >
            {copy.notInList}
          </button>
        </div>
      ) : null}

      {!done && activity.checkInOpen && step === 'walkin' ? (
        <form onSubmit={continueWalkIn} className="mt-5 space-y-3">
          <button type="button" onClick={() => setStep('pick')} className="text-xs font-semibold text-[#009179]">
            ← {copy.backList}
          </button>
          <h2 className="text-lg font-bold text-[#071F5E]">{copy.walkInTitle}</h2>
          <label className="block text-sm font-semibold text-[#071F5E]">
            {t.name} *
            <input
              className={inputClass}
              required
              value={walkIn.name}
              onChange={(e) => setWalkIn((m) => ({ ...m, name: e.target.value }))}
            />
          </label>
          <label className="block text-sm font-semibold text-[#071F5E]">
            {t.sex} *
            <select
              className={inputClass}
              required
              value={walkIn.sex}
              onChange={(e) => setWalkIn((m) => ({ ...m, sex: e.target.value as WalkInForm['sex'] }))}
            >
              <option value="">—</option>
              {t.sexOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-[#071F5E]">
            {t.age} *
            <input
              className={inputClass}
              inputMode="numeric"
              required
              value={walkIn.age}
              onChange={(e) => setWalkIn((m) => ({ ...m, age: e.target.value }))}
            />
          </label>
          <label className="block text-sm font-semibold text-[#071F5E]">
            {t.locality} *
            <input
              className={inputClass}
              required
              value={walkIn.locality}
              onChange={(e) => setWalkIn((m) => ({ ...m, locality: e.target.value }))}
            />
          </label>
          <label className="block text-sm font-semibold text-[#071F5E]">
            {t.phone}
            <input
              className={inputClass}
              value={walkIn.phone}
              onChange={(e) => setWalkIn((m) => ({ ...m, phone: e.target.value }))}
            />
          </label>
          <label className="block text-sm font-semibold text-[#071F5E]">
            {t.documentId}
            <input
              className={inputClass}
              value={walkIn.documentId}
              onChange={(e) => setWalkIn((m) => ({ ...m, documentId: e.target.value }))}
            />
          </label>
          <label className="block text-sm font-semibold text-[#071F5E]">
            {t.organization}
            <input
              className={inputClass}
              value={walkIn.organization}
              onChange={(e) => setWalkIn((m) => ({ ...m, organization: e.target.value }))}
            />
          </label>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <button
            type="submit"
            className="min-h-14 w-full rounded-2xl bg-[#009179] text-lg font-bold text-white"
          >
            {copy.signLabel} →
          </button>
        </form>
      ) : null}

      {!done && activity.checkInOpen && step === 'sign' ? (
        <form onSubmit={submit} className="mt-5 space-y-3">
          <button
            type="button"
            onClick={() => {
              setStep(selected ? 'pick' : 'walkin');
              setSignature(null);
              setError('');
            }}
            className="text-xs font-semibold text-[#009179]"
          >
            ← {copy.backList}
          </button>
          <p className="text-sm font-semibold text-[#071F5E]">{copy.signAs(signerName)}</p>
          <SignaturePad label={copy.signLabel} clearLabel={copy.clearSign} onChange={setSignature} />
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          <button
            type="submit"
            disabled={busy || !signature}
            className="min-h-14 w-full rounded-2xl bg-[#009179] text-lg font-bold text-white disabled:opacity-60"
          >
            {busy ? t.sending : copy.submit}
          </button>
        </form>
      ) : null}
    </ActividadFrame>
  );
}
