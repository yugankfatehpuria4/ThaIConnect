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
  User,
  Phone,
  Calendar,
  FileText,
  ShieldAlert,
  PhoneCall,
  MessageCircle,
} from 'lucide-react';
import {
  BLOOD_GROUPS,
  getNearbyHospitals,
  NearbyHospital,
  HOSPITALS,
  calculateDistance,
  estimateTransitTimeMinutes,
  SOCKET_EVENTS,
  SosAcceptedPayload,
} from '@thalai/shared';
import { LOCATION_HELP, useUserLocation } from '@/hooks/useUserLocation';
import { useSocket } from '@/context/SocketContext';

type SOSModalProps = {
  isOpen: boolean;
  onCloseAction: () => void;
};

type AcceptedDonorInfo = {
  donorId: string;
  donorName: string;
  donorPhone?: string;
  hospital?: string;
};

type UserProfileShape = {
  id?: string;
  _id?: string;
  name?: string;
  phone?: string;
  bloodGroup?: string;
  age?: number | string;
  role?: string;
};

export default function SOSModal({ isOpen, onCloseAction }: SOSModalProps) {
  const { socket } = useSocket();
  const [step, setStep] = useState(0);

  // User auth state
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loggedInUserName, setLoggedInUserName] = useState('');

  // Form Fields
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [emergencyReason, setEmergencyReason] = useState('Acute transfusion requirement / Sudden Hb drop');
  const [bloodGroup, setBloodGroup] = useState('');
  const [hospital, setHospital] = useState('');

  // Status & Live tracking
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [donorsNotified, setDonorsNotified] = useState(0);
  const [acceptedDonor, setAcceptedDonor] = useState<AcceptedDonorInfo | null>(null);

  // Live geolocation detection
  const { location, status: locationStatus, retry: retryLocation } = useUserLocation();

  // Detect user login status & pre-fill saved details
  useEffect(() => {
    if (!isOpen) return;

    const applyUserData = (u: UserProfileShape | null) => {
      if (!u) return;
      setIsLoggedIn(true);
      if (u.name) {
        setLoggedInUserName(u.name);
        setPatientName((prev) => (prev ? prev : u.name || ''));
      }
      if (u.phone) {
        setPhone((prev) => (prev ? prev : u.phone || ''));
      }
      if (u.bloodGroup) {
        setBloodGroup((prev) => (prev ? prev : u.bloodGroup || ''));
      }
      if (u.age) {
        setPatientAge((prev) => (prev ? prev : String(u.age)));
      } else {
      }
    };

    try {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const u = JSON.parse(userStr);
        if (u && (u.id || u._id || u.name)) {
          applyUserData(u);
        }
      }
    } catch {}

    // Check /api/auth/me to get the freshest profile from the database
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    fetch('/api/auth/me', {
      credentials: 'include',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          applyUserData(data.user);
          try {
            localStorage.setItem(
              'user',
              JSON.stringify({ ...data.user, id: data.user.id || data.user._id })
            );
          } catch {}
        }
      })
      .catch(() => {});
  }, [isOpen]);

  // Nearby hospitals only from the real location. Without one, the patient
  // types the hospital; we never pretend they are somewhere else.
  const currentLat = location?.lat ?? null;
  const currentLng = location?.lng ?? null;
  const isGpsActive = locationStatus === 'ready' && !!location;

  const nearbyHospitals = useMemo(() => {
    if (currentLat === null || currentLng === null) return [];
    return getNearbyHospitals(currentLat, currentLng, 6);
  }, [currentLat, currentLng]);

  // Auto-select nearest hospital if not yet set
  useEffect(() => {
    if (isOpen && !hospital && nearbyHospitals.length > 0) {
      setHospital(nearbyHospitals[0].name);
    }
  }, [isOpen, hospital, nearbyHospitals]);

  // Distance calculation for currently entered hospital
  const currentHospitalDistance = useMemo(() => {
    if (!hospital.trim()) return null;
    const match = HOSPITALS.find(
      (h) => h.name.toLowerCase() === hospital.trim().toLowerCase()
    );
    if (match && currentLat !== null && currentLng !== null) {
      const dist = calculateDistance(currentLat, currentLng, match.lat, match.lng);
      const minutes = estimateTransitTimeMinutes(dist);
      return {
        distanceKm: Math.round(dist * 10) / 10,
        estimatedMinutes: minutes,
      };
    }
    return null;
  }, [hospital, currentLat, currentLng]);

  // Listen for real-time donor acceptance
  useEffect(() => {
    if (!socket || !isOpen) return;

    const handleAccepted = (data: unknown) => {
      const payload = data as Partial<SosAcceptedPayload> | null;
      if (payload && payload.donorName) {
        setAcceptedDonor({
          donorId: String(payload.donorId || ''),
          donorName: payload.donorName,
          donorPhone: payload.donorPhone,
          hospital: payload.hospital,
        });
      }
    };

    socket.on(SOCKET_EVENTS.SOS_ACCEPTED, handleAccepted);
    return () => {
      socket.off(SOCKET_EVENTS.SOS_ACCEPTED, handleAccepted);
    };
  }, [socket, isOpen]);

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
      setAcceptedDonor(null);
    }, 300);
  };

  const sendSOS = async () => {
    setError(null);

    // Validate requirements
    if (!bloodGroup) {
      setError('Please select the required blood group.');
      return;
    }
    if (!hospital.trim()) {
      setError('Please select or enter the destination hospital.');
      return;
    }

    if (!isLoggedIn) {
      // A guest SOS is matched only by where the patient is right now.
      if (!location) {
        setError('We need your location to alert donors near you. Allow location access, then tap "Refresh GPS".');
        return;
      }
      if (!patientName.trim() || patientName.trim().length < 2) {
        setError('Please enter the patient full name.');
        return;
      }
      if (!phone.trim() || phone.trim().length < 8) {
        setError('Please enter a valid contact phone number so donors can reach you.');
        return;
      }
    }

    setLoading(true);

    try {
      const payload: Record<string, unknown> = {
        hospital: hospital.trim(),
        bloodGroup,
        // Only a real position. Signed in without one, the server uses the saved location.
        ...(location ? { lat: location.lat, lng: location.lng } : {}),
        patientName: patientName.trim() || undefined,
        phone: phone.trim() || undefined,
        patientAge: patientAge ? parseInt(patientAge, 10) : undefined,
        emergencyReason: emergencyReason.trim() || undefined,
        isGuest: !isLoggedIn,
      };

      // If logged in, try authenticated /api/sos first; otherwise use /api/sos/public
      let endpoint = isLoggedIn ? '/api/sos' : '/api/sos/public';
      const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
      let res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      // If /api/sos failed with 401 or 403 (e.g. token expired, session mismatch, or donor role), automatically fall back to /api/sos/public
      if (!res.ok && (res.status === 401 || res.status === 403) && endpoint === '/api/sos') {
        endpoint = '/api/sos/public';
        res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Failed to dispatch SOS alert. Please call emergency services.');
        setLoading(false);
        return;
      }

      const notified =
        data.donorsNotified ??
        data.emailDelivery?.attempted ??
        (typeof data.message === 'string'
          ? parseInt(data.message.match(/(\d+)/)?.[1] || '0', 10)
          : 0);

      setDonorsNotified(notified);
      setStep(1);
    } catch {
      setError('Network connection error. Please check your internet connection.');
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
        <div className="fixed inset-0 z-1000 flex items-center justify-center p-3 sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={cancel}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="bg-white rounded-[24px] w-full max-w-lg overflow-hidden shadow-2xl relative z-10 max-h-[94vh] flex flex-col"
          >
            {/* Header */}
            <div className="bg-red p-5 text-white flex justify-between items-center shrink-0">
              <div>
                <div className="text-lg font-bold flex items-center gap-2">
                  <AlertCircle size={22} fill="white" className="text-red" />
                  Emergency SOS
                </div>
                <p className="text-xs text-white/90 mt-0.5 font-medium">
                  {isLoggedIn
                    ? 'Verified Patient Emergency Dispatch'
                    : 'Instant Emergency SOS · No Login Required'}
                </p>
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
                type="button"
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
                    {/* Emergency Mode Notification Banner */}
                    {!isLoggedIn ? (
                      <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2.5">
                        <ShieldAlert size={16} className="text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="font-semibold block text-amber-950">
                            Quick Emergency SOS (No Account or Login Required)
                          </strong>
                          <span>
                            Provide the patient&apos;s name and contact number below so nearby donors and hospitals can call or WhatsApp you directly upon accepting.
                          </span>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl p-2.5 text-xs text-emerald-800 flex items-center gap-2">
                          <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                          <span>
                            Signed in as <strong>{loggedInUserName || 'Verified Member'}</strong>. Profile details auto-filled (editable if requesting for someone else).
                          </span>
                        </div>
                        <div className="bg-blue-50 border border-blue-200/80 rounded-xl p-2.5 text-xs text-blue-900 flex items-start gap-2">
                          <Building2 size={15} className="text-blue-600 shrink-0 mt-0.5" />
                          <div>
                            <strong className="font-semibold block text-blue-950">
                              Hospital Central Hub Coordination
                            </strong>
                            <span>
                              All blood collection, screening, and transfusions are coordinated and performed at the designated hospital transfusion unit.
                            </span>
                          </div>
                        </div>
                      </>
                    )}

                    {/* Patient Name & Contact Details (Mandatory for Guests) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="sos-patient-name"
                          className="text-xs font-semibold text-gray-700 block mb-1"
                        >
                          Patient Name <span className="text-red">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            id="sos-patient-name"
                            name="patientName"
                            autoComplete="name"
                            value={patientName}
                            onChange={(e) => setPatientName(e.target.value)}
                            placeholder="e.g. Rahul Verma"
                            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm outline-none focus:border-red transition-colors text-gray-800 bg-white"
                          />
                          <User size={14} className="absolute right-3 top-3 text-gray-400 pointer-events-none" />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="sos-patient-phone"
                          className="text-xs font-semibold text-gray-700 block mb-1"
                        >
                          Emergency Phone / WhatsApp <span className="text-red">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="tel"
                            id="sos-patient-phone"
                            name="phone"
                            autoComplete="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="e.g. +91 98765 43210"
                            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm outline-none focus:border-red transition-colors text-gray-800 bg-white"
                          />
                          <Phone size={14} className="absolute right-3 top-3 text-gray-400 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {/* Patient Age & Emergency Reason */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div className="sm:col-span-1">
                        <label
                          htmlFor="sos-patient-age"
                          className="text-xs font-semibold text-gray-700 block mb-1"
                        >
                          Patient Age
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            id="sos-patient-age"
                            name="patientAge"
                            min="1"
                            max="120"
                            autoComplete="off"
                            value={patientAge}
                            onChange={(e) => setPatientAge(e.target.value)}
                            placeholder="e.g. 24"
                            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm outline-none focus:border-red transition-colors text-gray-800 bg-white"
                          />
                          <Calendar size={14} className="absolute right-3 top-3 text-gray-400 pointer-events-none" />
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label
                          htmlFor="sos-emergency-reason"
                          className="text-xs font-semibold text-gray-700 block mb-1"
                        >
                          Reason for SOS / Symptoms
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            id="sos-emergency-reason"
                            name="emergencyReason"
                            autoComplete="off"
                            value={emergencyReason}
                            onChange={(e) => setEmergencyReason(e.target.value)}
                            placeholder="e.g. Acute Hb drop, Thalassemia transfusion crisis"
                            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm outline-none focus:border-red transition-colors text-gray-800 bg-white"
                          />
                          <FileText size={14} className="absolute right-3 top-3 text-gray-400 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {/* Required Blood Group */}
                    <div>
                      <label
                        htmlFor="sos-blood-group"
                        className="text-xs font-semibold text-gray-700 block mb-1"
                      >
                        Required Blood Group <span className="text-red">*</span>
                      </label>
                      <select
                        id="sos-blood-group"
                        name="bloodGroup"
                        autoComplete="off"
                        value={bloodGroup}
                        onChange={(e) => setBloodGroup(e.target.value)}
                        className="w-full border border-gray-200 rounded-xl p-2.5 text-xs sm:text-sm outline-none focus:border-red transition-colors text-gray-800 bg-white"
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
                                  {location.source === 'live' ? 'Live location detected' : location.source === 'manual' ? 'Location picked on the map' : location.source === 'approximate' ? `Approximate location${location.place ? ` (${location.place})` : ''}` : 'Your last saved location'}
                                </span>
                                <span className="text-gray-500 ml-1.5 font-mono">
                                  ({location.lat.toFixed(4)}°, {location.lng.toFixed(4)}°)
                                </span>
                              </div>
                            </>
                          ) : (
                            <>
                              <MapPin size={14} className="text-amber-500 shrink-0" />
                              <span className="text-gray-700">
                                {locationStatus === 'ready' ? 'Location unknown' : LOCATION_HELP[locationStatus]}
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
                        <div className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                          <Building2 size={13} className="text-red" />
                          Nearby Transfusion Hospitals (Ranked by reach-out distance)
                        </div>
                        <span className="text-[11px] text-gray-400">
                          {isGpsActive ? 'Live Distance' : 'Estimated Hubs'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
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

                    {/* Destination Hospital Input */}
                    <div>
                      <label
                        htmlFor="sos-hospital-name"
                        className="text-xs font-semibold text-gray-700 block mb-1"
                      >
                        Destination Hospital Name <span className="text-red">*</span>
                      </label>
                      <input
                        type="text"
                        id="sos-hospital-name"
                        name="hospitalName"
                        autoComplete="off"
                        value={hospital}
                        onChange={(e) => setHospital(e.target.value)}
                        placeholder="Select above or type hospital name (e.g. SMS Hospital)"
                        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-xs sm:text-sm outline-none focus:border-red transition-colors text-gray-800 bg-white"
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
                      <div className="bg-red/10 border border-red/20 text-red text-xs px-3.5 py-2.5 rounded-xl font-medium flex items-center gap-2">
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

                    {/* Live Donor Acceptance Banner */}
                    {acceptedDonor ? (
                      <div className="bg-emerald-500 text-white rounded-2xl p-4 mb-4 shadow-md flex flex-col gap-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs uppercase font-bold tracking-wider text-emerald-100 flex items-center gap-1.5">
                            <CheckCircle2 size={14} /> Donor Matched & En Route!
                          </span>
                          <span className="text-[11px] bg-white/20 px-2 py-0.5 rounded-full font-medium">
                            Status: Accepted
                          </span>
                        </div>
                        <div className="text-base font-bold">
                          {acceptedDonor.donorName}
                        </div>
                        <p className="text-xs text-white/90">
                          Donor is travelling to <strong>{hospital}</strong>. You can reach out directly:
                        </p>
                        {acceptedDonor.donorPhone && (
                          <div className="flex items-center gap-2 mt-1">
                            <a
                              href={`tel:${acceptedDonor.donorPhone}`}
                              className="flex items-center gap-1 text-xs font-bold bg-white text-emerald-800 px-3 py-1.5 rounded-xl hover:bg-emerald-50 transition-colors shadow-xs"
                            >
                              <PhoneCall size={12} /> Call Donor
                            </a>
                            <a
                              href={`https://wa.me/${acceptedDonor.donorPhone.replace(/\D/g, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 text-xs font-bold bg-emerald-700 text-white px-3 py-1.5 rounded-xl hover:bg-emerald-800 transition-colors shadow-xs"
                            >
                              <MessageCircle size={12} /> WhatsApp Donor
                            </a>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 text-xs text-amber-900 flex items-center gap-2">
                        <Loader2 size={14} className="animate-spin text-amber-600 shrink-0" />
                        <span>
                          Awaiting donor confirmation. Alerts sent via real-time sockets, SMS, and WhatsApp.
                        </span>
                      </div>
                    )}

                    {/* Emergency Request Summary Card */}
                    <div className="bg-gray-50 border border-gray-100 rounded-xl p-3.5 mb-4 text-xs flex flex-col gap-2">
                      <div className="flex justify-between text-gray-700">
                        <span className="text-gray-500">Patient Name:</span>
                        <strong className="text-gray-900">{patientName || 'Emergency Requester'}</strong>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span className="text-gray-500">Emergency Contact:</span>
                        <strong className="text-gray-900">{phone || 'Profile Number'}</strong>
                      </div>
                      <div className="flex justify-between text-gray-700">
                        <span className="text-gray-500">Hospital Central Hub:</span>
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

                    <div className="bg-blue-50 border border-blue-200/60 rounded-xl p-3 mb-4 text-xs text-blue-900 flex items-start gap-2">
                      <Building2 size={15} className="text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <strong className="font-semibold block text-blue-950">Reporting at Hospital Hub</strong>
                        <span>Both patient and donor report to {hospital} Transfusion Unit. Blood typing, cross-matching, and transfusion are coordinated directly on-site by hospital medical staff.</span>
                      </div>
                    </div>

                    <p className="text-[12px] text-gray-600 leading-relaxed">
                      Keep your mobile phone nearby. Nearby verified blood donors have been alerted and will coordinate immediately. If no donor responds within 30 seconds, this emergency request auto-escalates to regional blood bank registries.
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
                      Dispatching Emergency Alert...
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
                  Close & Monitor
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
