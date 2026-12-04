'use client';
import { useState, useEffect, useCallback } from 'react';
import { AlertCircle, CheckCircle2, Clock, MapPin, ChevronDown, Phone } from 'lucide-react';

type Responder = { response?: string; respondedAt?: string };

type SOSAlert = {
  _id: string;
  bloodGroup?: string;
  hospital?: string;
  status: string;
  createdAt: string;
  completedAt?: string;
  requestType?: string;
  acceptedDonor?: { name?: string; phone?: string; bloodGroup?: string } | null;
  responders?: Responder[];
};

// What each status means to the patient.
const statusConfig: Record<string, { label: string; chipClass: string; icon: React.ReactNode }> = {
  active: { label: 'Waiting for a donor', chipClass: 'chip-amber', icon: <Clock size={12} /> },
  dispatched: { label: 'Waiting for a donor', chipClass: 'chip-amber', icon: <Clock size={12} /> },
  resolved: { label: 'Donor accepted', chipClass: 'chip-blue', icon: <CheckCircle2 size={12} /> },
  completed: { label: 'Donation received', chipClass: 'chip-green', icon: <CheckCircle2 size={12} /> },
  expired: { label: 'No donor in time', chipClass: 'chip-red', icon: <AlertCircle size={12} /> },
  cancelled: { label: 'Cancelled', chipClass: 'chip-gray', icon: <AlertCircle size={12} /> },
};
const unknownStatus = { label: 'Unknown', chipClass: 'chip-gray', icon: <Clock size={12} /> };

// Minutes from sending the SOS to the donor accepting it, or null.
function responseMinutes(alert: SOSAlert): number | null {
  const accepted = alert.responders?.find((r) => r.response === 'accepted' && r.respondedAt);
  if (!accepted?.respondedAt) return null;
  return Math.max(1, Math.round((new Date(accepted.respondedAt).getTime() - new Date(alert.createdAt).getTime()) / 60000));
}

export default function SOSHistoryPage() {
  const [alerts, setAlerts] = useState<SOSAlert[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch('/api/sos', { credentials: 'include' })
      .then(async (res) => {
        if (res.status === 401) throw new Error('Session expired. Please log in again.');
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Could not load your SOS history.');
        setAlerts(Array.isArray(data) ? data : []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load your SOS history.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  // The patient confirms the donor really donated; this records the donation.
  const confirmDonation = async (id: string) => {
    setSaving(id);
    setError(null);
    try {
      const res = await fetch(`/api/sos/${id}/complete`, { method: 'POST', credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not record the donation.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the donation.');
    } finally {
      setSaving(null);
    }
  };

  const times = alerts.map(responseMinutes).filter((m): m is number => m !== null);
  const stats = {
    total: alerts.length,
    answered: alerts.filter((a) => a.status === 'resolved' || a.status === 'completed').length,
    waiting: alerts.filter((a) => a.status === 'active' || a.status === 'dispatched').length,
    avgResponse: times.length ? `${Math.round(times.reduce((a, b) => a + b, 0) / times.length)} min` : '—',
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">SOS History</h1>
        <p className="text-sm text-gray-500 mt-1">Your emergency blood requests and what happened to each</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { value: stats.total, label: 'Total SOS alerts', color: 'text-gray-800' },
          { value: stats.answered, label: 'A donor accepted', color: 'text-green' },
          { value: stats.waiting, label: 'Waiting for a donor', color: 'text-amber' },
          { value: stats.avgResponse, label: 'Avg. time to a donor accepting', color: 'text-blue' },
        ].map((s) => (
          <div key={s.label} className="bg-white border border-gray-100 rounded-sm p-4">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-gray-400 font-medium">{s.label}</div>
          </div>
        ))}
      </div>

      {error && <div className="chip chip-red w-fit">{error}</div>}

      {loading ? (
        <div className="card flex items-center justify-center py-12">
          <div className="w-8 h-8 border-3 border-red-glow border-t-red rounded-full animate-spin"></div>
          <span className="ml-3 text-sm text-gray-500">Loading SOS history...</span>
        </div>
      ) : alerts.length === 0 ? (
        <div className="card text-center text-sm text-gray-500 py-10">You haven&apos;t sent any SOS yet.</div>
      ) : (
        <div className="flex flex-col gap-3">
          {alerts.map((alert) => {
            const config = statusConfig[alert.status] || unknownStatus;
            const isExpanded = expanded === alert._id;
            const minutes = responseMinutes(alert);
            return (
              <div key={alert._id} className="card hover:shadow-md transition-shadow">
                <div className="flex items-center gap-4 cursor-pointer" onClick={() => setExpanded(isExpanded ? null : alert._id)}>
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${alert.status === 'completed' ? 'bg-green-bg text-green' : alert.status === 'resolved' ? 'bg-blue-bg text-blue' : 'bg-amber-bg text-amber'}`}>
                    <AlertCircle size={22} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-gray-800">
                        {alert.requestType === 'direct' ? 'Request to a donor' : 'Emergency blood request'}
                      </span>
                      <span className="bg-red-glow text-red text-[11px] font-bold px-2 py-0.5 rounded-md">{alert.bloodGroup || 'N/A'}</span>
                    </div>
                    <div className="text-[12px] text-gray-400 mt-1 flex items-center gap-3">
                      <span className="flex items-center gap-1"><MapPin size={12} /> {alert.hospital || 'Hospital not given'}</span>
                      <span className="flex items-center gap-1"><Clock size={12} /> {new Date(alert.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`chip ${config.chipClass}`}>{config.icon} {config.label}</span>
                    <ChevronDown size={16} className={`text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col gap-3 text-sm">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <div className="text-gray-400 text-xs font-medium mb-1">Sent</div>
                        <div className="font-semibold text-gray-800">{new Date(alert.createdAt).toLocaleString('en-IN')}</div>
                      </div>
                      <div>
                        <div className="text-gray-400 text-xs font-medium mb-1">Donor accepted after</div>
                        <div className="font-semibold text-gray-800">{minutes ? `${minutes} min` : '—'}</div>
                      </div>
                    </div>

                    {alert.acceptedDonor && (
                      <div className="bg-blue-bg text-blue px-3 py-2 rounded-lg text-[12px] font-semibold flex flex-wrap items-center gap-3">
                        <span>Donor: {alert.acceptedDonor.name || 'Donor'} ({alert.acceptedDonor.bloodGroup || 'N/A'})</span>
                        {alert.acceptedDonor.phone && (
                          <a href={`tel:${alert.acceptedDonor.phone}`} className="flex items-center gap-1 underline">
                            <Phone size={12} /> {alert.acceptedDonor.phone}
                          </a>
                        )}
                      </div>
                    )}

                    {alert.status === 'resolved' && (
                      <button
                        onClick={() => confirmDonation(alert._id)}
                        disabled={saving === alert._id}
                        className="w-fit rounded-lg bg-green px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
                      >
                        {saving === alert._id ? 'Saving…' : 'Donation received'}
                      </button>
                    )}
                    {alert.status === 'completed' && alert.completedAt && (
                      <div className="bg-green-bg text-green px-3 py-2 rounded-lg text-[12px] font-semibold">
                        Donation received on {new Date(alert.completedAt).toLocaleDateString('en-IN')}.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
