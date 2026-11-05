'use client';
import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  X,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Building2,
  Clock,
  Check,
} from 'lucide-react';
import {
  BLOOD_GROUPS,
  getNearbyHospitals,
  NearbyHospital,
  HOSPITALS,
  calculateDistance,
  estimateTransitTimeMinutes,
} from '@thalai/shared';
import { useUserLocation } from '@/hooks/useUserLocation';

type SOSModalProps = {
  isOpen: boolean;
  onCloseAction: () => void;
};

export default function SOSModal({ isOpen, onCloseAction }: SOSModalProps) {
  const [step, setStep] = useState(0);
  const [bloodGroup, setBloodGroup] = useState('');
  const [hospital, setHospital] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [donorsNotified, setDonorsNotified] = useState(0);

  // Live geolocation detection
  const { location, status: locationStatus, retry: retryLocation } = useUserLocation();

  // Pre-fill user blood group from local storage or profile on mount
  useEffect(() => {
    if (!isOpen) return;
    try {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const u = JSON.parse(userStr);
        if (u.bloodGroup && !bloodGroup) {
          setBloodGroup(u.bloodGroup);
        }
      }
    } catch {}
  }, [isOpen, bloodGroup]);

  // Compute nearby hospitals based on detected coordinates (or default to Delhi central coordinates)
  const currentLat = location?.lat ?? 28.5672;
  const currentLng = location?.lng ?? 77.2100;
  const isGpsActive = locationStatus === 'ready' && !!location;

  const nearbyHospitals = useMemo(() => {
    return getNearbyHospitals(currentLat, currentLng, 6);
  }, [currentLat, currentLng]);

  // Auto-select nearest hospital if not yet set
  useEffect(() => {
    if (isOpen && !hospital && nearbyHospitals.length > 0) {
      const nearest = nearbyHospitals[0];
      setHospital(nearest.name);
    }
  }, [isOpen, hospital, nearbyHospitals]);

  // Distance for currently entered hospital
  const currentHospitalDistance = useMemo(() => {
    if (!hospital.trim()) return null;
    const match = HOSPITALS.find(
      (h) => h.name.toLowerCase() === hospital.trim().toLowerCase()
    );
    if (match) {
      const dist = calculateDistance(currentLat, currentLng, match.lat, match.lng);
      const minutes = estimateTransitTimeMinutes(dist);
      return {
        distanceKm: Math.round(dist * 10) / 10,
        estimatedMinutes: minutes,
      };
    }
    return null;
  }, [hospital, currentLat, currentLng]);

  const handleSelectHospital = (h: NearbyHospital) => {
    setHospital(h.name);
  };

  const cancel = () => {
    onCloseAction();
    setTimeout(() => {
      setStep(0);
      setBloodGroup('');
      setHospital('');
      setError(null);
      setLoading(false);
      setDonorsNotified(0);
    }, 300);
  };

  const sendSOS = async () => {
    setError(null);
    setLoading(true);

    try {
      const res = await fetch('/api/sos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include', // auth via the httpOnly session cookie
        body: JSON.stringify({
          hospital: hospital.trim(),
          bloodGroup,
          lat: location?.lat,
          lng: location?.lng,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Failed to send SOS alert. Please try again.');
        setLoading(false);
        return;
      }

      // Use emailDelivery.attempted or parse from message
      const notified =
        data.emailDelivery?.attempted ??
        (typeof data.message === 'string'
          ? parseInt(data.message.match(/(\d+)/)?.[1] || '0', 10)
          : 0);

      setDonorsNotified(notified);
      setStep(1);
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDone = () => {
    cancel();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-1000 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={cancel}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-white rounded-[24px] w-full max-w-lg overflow-hidden shadow-2xl relative z-10 max-h-[92vh] flex flex-col"
          >
            {/* Header */}
            <div className="bg-red p-5 text-white flex justify-between items-center shrink-0">
              <div>
                <div className="text-lg font-bold flex items-center gap-2">
                  <AlertCircle size={22} fill="white" className="text-red" />
                  Emergency SOS
                </div>
                <div className="flex gap-1.5 mt-2.5">
                  {[0, 1].map((i) => (
                    <div
                      key={i}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        step >= i ? 'bg-white w-6' : 'bg-white/40 w-2'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <button
                onClick={cancel}
                className="text-white/80 hover:text-white transition-colors p-1"
                aria-label="Close SOS Modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="p-5 overflow-y-auto flex-1">
              <AnimatePresence mode="wait">
                {step === 0 && (
                  <motion.div
                    key="step0"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="flex flex-col gap-3.5"
                  >
                    <div>
                      <h3 className="text-[15px] font-semibold text-gray-900">
                        Confirm Emergency Details
                      </h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Alerting nearest verified blood donors within a 15 km radius
                      </p>
                    </div>

                    {/* Blood Group Required */}
                    <div>
                      <label className="text-xs font-semibold text-gray-700 block mb-1.5">
                        Required Blood Group
                      </label>
                      <select
                        id="sos-blood-group"
                        name="bloodGroup"
                        autoComplete="off"
                        value={bloodGroup}
                        onChange={(e) => setBloodGroup(e.target.value)}
                        className="w-full border border-gray-200 rounded-xl p-3 text-sm outline-none focus:border-red transition-colors text-gray-800 bg-white"
                      >
                        <option value="">Select Blood Group Required</option>
                        {BLOOD_GROUPS.map((bg) => (
                          <option key={bg} value={bg}>
                            {bg} {bg === 'O-' ? '(Universal Donor)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Geolocation Status Bar */}
                    <div className="bg-gray-50 border border-gray-200/80 rounded-xl p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          {locationStatus === 'locating' ? (
                            <>
                              <Loader2 size={14} className="animate-spin text-red" />
                              <span className="text-gray-700 font-medium">
                                Detecting your live coordinates...
                              </span>
                            </>
                          ) : isGpsActive ? (
                            <>
                              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                              <div>
                                <span className="font-semibold text-emerald-700">
                                  Live Location Detected
                                </span>
                                <span className="text-gray-500 ml-1.5">
                                  ({location.lat.toFixed(4)}°, {location.lng.toFixed(4)}°)
                                </span>
                              </div>
                            </>
                          ) : (
                            <>
                              <MapPin size={14} className="text-amber-500" />
                              <span className="text-gray-700">
                                Using regional healthcare coordinates
                              </span>
                            </>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={retryLocation}
                          className="flex items-center gap-1 text-[11px] font-medium text-red hover:text-red-dark transition-colors px-2 py-0.5 rounded-lg hover:bg-red/5"
                        >
                          <RefreshCw size={11} /> Refresh GPS
                        </button>
                      </div>
                    </div>

                    {/* Available Nearby Hospitals Section */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                          <Building2 size={13} className="text-red" />
                          Nearby Transfusion Hospitals (Ranked by reach-out distance)
                        </label>
                        <span className="text-[11px] text-gray-400">
                          {isGpsActive ? 'Live Distance' : 'Estimated Hubs'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                        {nearbyHospitals.map((h) => {
                          const isSelected =
                            hospital.trim().toLowerCase() === h.name.toLowerCase();
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => handleSelectHospital(h)}
                              className={`text-left p-2.5 rounded-xl border text-xs transition-all relative flex flex-col justify-between ${
                                isSelected
                                  ? 'border-red bg-red-glow/30 ring-1 ring-red/30'
                                  : 'border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50/80'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-1 mb-1">
                                <span className="font-semibold text-gray-900 line-clamp-1">
                                  {h.name}
                                </span>
                                {isSelected && (
                                  <span className="w-4 h-4 rounded-full bg-red text-white flex items-center justify-center shrink-0">
                                    <Check size={10} strokeWidth={3} />
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between text-[11px] mt-1 text-gray-600">
                                <span className="flex items-center gap-1 font-medium text-red">
                                  <Navigation size={10} />
                                  {h.distanceKm} km away
                                </span>
                                <span className="flex items-center gap-1 text-gray-500">
                                  <Clock size={10} />
                                  ~{h.estimatedMinutes} mins
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Selected Hospital Name Input */}
                    <div>
                      <label
                        htmlFor="hospital-name"
                        className="text-xs font-semibold text-gray-700 block mb-1.5"
                      >
                        Destination Hospital Name
                      </label>
                      <input
                        type="text"
                        id="hospital-name"
                        name="hospital-name"
                        autoComplete="off"
                        value={hospital}
                        onChange={(e) => setHospital(e.target.value)}
                        placeholder="Select above or type hospital name (e.g. AIIMS Delhi)"
                        className="w-full border border-gray-200 rounded-xl p-3 text-sm outline-none focus:border-red transition-colors text-gray-800 bg-white"
                      />
                      {currentHospitalDistance && (
                        <div className="flex items-center gap-2 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-3 py-1.5 rounded-lg mt-1.5 font-medium">
                          <MapPin size={12} className="shrink-0" />
                          <span>
                            Reach-out distance: <strong>{currentHospitalDistance.distanceKm} km</strong> (~{currentHospitalDistance.estimatedMinutes} mins transit)
                          </span>
                        </div>
                      )}
                    </div>

                    {error && (
                      <div className="bg-red/10 border border-red/20 text-red text-[13px] px-3.5 py-2.5 rounded-xl font-medium flex items-center gap-2">
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{error}</span>
                      </div>
                    )}
                  </motion.div>
                )}

                {step === 1 && (
                  <motion.div
                    key="step1"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    className="py-2"
                  >
                    <h3 className="text-[17px] font-bold text-green flex items-center gap-2 mb-3">
                      <CheckCircle2 size={20} /> SOS Alert Dispatched!
                    </h3>

                    <div className="bg-green-bg border border-green/20 text-green px-4 py-3.5 rounded-xl text-[13px] font-semibold mb-4">
                      {donorsNotified > 0
                        ? `🚨 ${donorsNotified} compatible ${bloodGroup} donor${
                            donorsNotified !== 1 ? 's' : ''
                          } nearby alerted in real time`
                        : `🚨 SOS alert sent for ${bloodGroup} · Nearby donors alerted in real time`}
                    </div>

                    <div className="bg-gray-50 border border-gray-100 rounded-xl p-3.5 mb-4 text-xs flex flex-col gap-2">
                      <div className="flex justify-between text-gray-700">
                        <span className="text-gray-500">Destination:</span>
                        <strong className="text-gray-900">{hospital || 'Nearest Emergency Center'}</strong>
                      </div>
                      {currentHospitalDistance && (
                        <div className="flex justify-between text-gray-700">
                          <span className="text-gray-500">Distance from you:</span>
                          <span className="font-semibold text-emerald-700">
                            {currentHospitalDistance.distanceKm} km (~{currentHospitalDistance.estimatedMinutes} mins)
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-gray-700">
                        <span className="text-gray-500">Required Group:</span>
                        <strong className="text-red font-bold">{bloodGroup}</strong>
                      </div>
                    </div>

                    <p className="text-[13px] text-gray-600 leading-relaxed">
                      You will receive an instant dashboard alert and push notification the moment a nearby donor accepts. If no donor accepts within 30 seconds, our matching system automatically escalates to regional medical donor networks.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Footer Buttons */}
            <div className="p-5 pt-0 flex gap-3 shrink-0">
              {step === 0 && (
                <button
                  type="button"
                  onClick={cancel}
                  className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors text-sm"
                >
                  Cancel
                </button>
              )}
              {step === 0 ? (
                <button
                  type="button"
                  onClick={sendSOS}
                  disabled={loading || !bloodGroup || !hospital.trim()}
                  className="flex-1 py-3 bg-red hover:bg-red-dark text-white font-semibold rounded-xl transition-colors shadow-md flex items-center justify-center gap-2 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Dispatching Alert...
                    </>
                  ) : (
                    <>
                      🚨 Send SOS Alert
                      <ChevronRight size={16} />
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDone}
                  className="flex-1 py-3 bg-red hover:bg-red-dark text-white font-semibold rounded-xl transition-colors shadow-md flex items-center justify-center gap-2 text-sm"
                >
                  Return to Dashboard
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
