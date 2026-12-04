'use client';
import { useEffect, useState } from 'react';
import { Activity, Download, Calendar, MapPin, Clock, Droplet } from 'lucide-react';

// One donation as returned by GET /api/donor/history.
type Donation = {
  _id: string;
  date: string;
  location?: string;
  hospitalName?: string;
  type: string;
  recipientType: string;
  status: 'Completed' | 'Scheduled' | 'Pending';
  unitsDonated?: number;
  hbLevel?: number;
};

const typeConfig: Record<string, { color: string; icon: string }> = {
  'Whole blood': { color: 'chip-red', icon: '🩸' },
  Platelets: { color: 'chip-amber', icon: '🔬' },
  Plasma: { color: 'chip-blue', icon: '💧' },
};

const statusChip: Record<string, string> = { Completed: 'chip-green', Scheduled: 'chip-amber', Pending: 'chip-amber' };

export default function DonationHistoryPage() {
  const [history, setHistory] = useState<Donation[]>([]);
  const [daysUntilEligible, setDaysUntilEligible] = useState<number | null>(null);
  const [nextEligibleDate, setNextEligibleDate] = useState<Date | null>(null);
  const [thisYear, setThisYear] = useState(0);
  const [bloodGroup, setBloodGroup] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'Completed' | 'Scheduled'>('all');
  const [typeF, setTypeF] = useState('all');

  useEffect(() => {
    const opts = { credentials: 'include' as const };
    Promise.all([
      fetch('/api/donor/history', opts).then((r) => r.json()),
      fetch('/api/donor/dashboard', opts).then((r) => r.json()),
      fetch('/api/auth/me', opts).then((r) => r.json()),
    ])
      .then(([historyData, dashboard, me]) => {
        const list: Donation[] = Array.isArray(historyData) ? historyData : [];
        const days = typeof dashboard?.daysUntilEligible === 'number' ? dashboard.daysUntilEligible : null;
        const now = new Date();
        setHistory(list);
        setDaysUntilEligible(days);
        setNextEligibleDate(days ? new Date(now.getTime() + days * 24 * 60 * 60 * 1000) : null);
        setThisYear(list.filter((d) => d.status === 'Completed' && new Date(d.date).getFullYear() === now.getFullYear()).length);
        setBloodGroup(me?.user?.bloodGroup ?? null);
      })
      .catch(() => setError('Could not load your donation history.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = history.filter((d) => (filter === 'all' || d.status === filter) && (typeF === 'all' || d.type === typeF));
  const completed = history.filter((d) => d.status === 'Completed');

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Donation History</h1>
          <p className="text-sm text-gray-500 mt-1">Every donation recorded after a patient confirms it</p>
        </div>
        <a
          href="/api/donor/export-csv"
          className="flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors"
        >
          <Download size={16} /> Export history (CSV)
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white border border-gray-100 rounded-[12px] p-4">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-2.5 bg-red-glow text-red"><Droplet size={18} /></div>
          <div className="text-2xl font-bold text-gray-800">{completed.length}</div>
          <div className="text-xs text-gray-400 font-medium">Total donations</div>
          <div className="text-[11px] font-medium mt-1.5 text-green">{thisYear} this year</div>
        </div>
        <div className="bg-white border border-gray-100 rounded-[12px] p-4">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-2.5 bg-green-bg text-green"><Activity size={18} /></div>
          <div className="text-2xl font-bold text-gray-800">{completed.length * 3}</div>
          <div className="text-xs text-gray-400 font-medium">Lives impacted</div>
          <div className="text-[11px] font-medium mt-1.5 text-gray-500">Each donation can help up to 3 people</div>
        </div>
        <div className="bg-white border border-gray-100 rounded-[12px] p-4">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-2.5 bg-blue-bg text-blue"><Calendar size={18} /></div>
          <div className="text-2xl font-bold text-gray-800">{daysUntilEligible ?? '—'}</div>
          <div className="text-xs text-gray-400 font-medium">Days until you can donate</div>
          <div className="text-[11px] font-medium mt-1.5 text-gray-500">
            {nextEligibleDate
              ? `From ${nextEligibleDate.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}`
              : 'You can donate now'}
          </div>
        </div>
        <div className="bg-white border border-gray-100 rounded-[12px] p-4">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center mb-2.5 bg-amber-bg text-amber"><Clock size={18} /></div>
          <div className="text-2xl font-bold text-gray-800">{bloodGroup || '—'}</div>
          <div className="text-xs text-gray-400 font-medium">Your blood group</div>
          <div className="text-[11px] font-medium mt-1.5 text-gray-500">{bloodGroup ? 'From your profile' : 'Set it in your profile'}</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'Completed', 'Scheduled'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${filter === f ? 'bg-red text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'}`}
          >
            {f === 'all' ? 'All' : f}
          </button>
        ))}
        <div className="ml-auto">
          <select value={typeF} onChange={(e) => setTypeF(e.target.value)} className="border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none bg-white">
            <option value="all">All types</option>
            <option value="Whole blood">Whole blood</option>
            <option value="Platelets">Platelets</option>
            <option value="Plasma">Plasma</option>
          </select>
        </div>
      </div>

      <div className="card">
        {error && <div className="chip chip-red w-fit mb-3">{error}</div>}
        {loading ? (
          <div className="text-sm text-gray-500 py-8 text-center">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="text-sm text-gray-500 py-8 text-center">
            No donations yet. When you accept an SOS and the patient confirms the donation, it appears here.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] text-left">
              <thead className="text-[11px] text-gray-400 uppercase border-b border-gray-100">
                <tr>
                  <th className="pb-3 font-semibold">Date</th>
                  <th className="pb-3 font-semibold">Hospital</th>
                  <th className="pb-3 font-semibold">Type</th>
                  <th className="pb-3 font-semibold">For</th>
                  <th className="pb-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="text-gray-800">
                {filtered.map((d) => {
                  const tc = typeConfig[d.type] || typeConfig['Whole blood'];
                  return (
                    <tr key={d._id} className="border-b border-gray-50 hover:bg-gray-50/50">
                      <td className="py-3 font-medium">
                        {new Date(d.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="py-3 flex items-center gap-1.5"><MapPin size={12} className="text-gray-400" />{d.hospitalName || d.location || '—'}</td>
                      <td className="py-3"><span className={`chip text-[10px] py-0.5 ${tc.color}`}>{tc.icon} {d.type}</span></td>
                      <td className="py-3">{d.recipientType}</td>
                      <td className="py-3">
                        <span className={`chip ${statusChip[d.status] || 'chip-gray'}`}><span className="chip-dot"></span>{d.status}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
