import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { BloodGroupPicker } from '@/components/BloodGroupPicker';
import { Button, Notice, Screen, Segmented, TextField } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { colors, space, type, type BloodGroup } from '@/lib/theme';
import { useAuth, type AppRole } from '@/state/auth';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ROLES: { value: AppRole; label: string }[] = [
  { value: 'donor', label: "I'm a donor" },
  { value: 'patient', label: "I'm a patient" },
];

const INTRO: Record<AppRole, { title: string; body: string; button: string; blood: string }> = {
  donor: {
    title: 'Become a donor',
    body: 'Patients near you who need your blood group will be able to reach you in an emergency.',
    button: 'Create donor account',
    blood: 'Choose your blood group so we can match you',
  },
  patient: {
    title: 'Create a patient account',
    body: 'Find compatible donors near you and send an emergency SOS in one tap.',
    button: 'Create patient account',
    blood: 'Choose your blood group so we can find compatible donors',
  },
};

export default function RegisterScreen() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<AppRole>('donor');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  // Same rules as RegisterSchema in backend/src/routes/api.ts.
  const errors = {
    name: name.trim().length < 2 ? 'Enter your full name' : undefined,
    email: !EMAIL_RE.test(email.trim()) ? 'Enter a valid email' : undefined,
    password:
      password.length < 8 ? 'At least 8 characters' : !/[A-Za-z]/.test(password) || !/\d/.test(password) ? 'Use at least one letter and one number' : undefined,
    bloodGroup: !bloodGroup ? INTRO[role].blood : undefined,
  };
  const valid = !Object.values(errors).some(Boolean);

  const submit = async () => {
    setTouched(true);
    if (!valid || !bloodGroup) return;
    setSubmitting(true);
    setError(null);
    try {
      await register({ name: name.trim(), email, phone, password, bloodGroup, role });
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  };

  const show = (field: keyof typeof errors) => (touched ? errors[field] : undefined);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ gap: space.xs, marginTop: space.lg }}>
          <Text style={type.title}>{INTRO[role].title}</Text>
          <Text style={[type.body, { color: colors.muted }]}>{INTRO[role].body}</Text>
        </View>

        <Segmented options={ROLES} value={role} onChange={setRole} />

        {error ? <Notice tone="brand" title="Could not create account" body={error} /> : null}

        <View style={{ gap: space.md }}>
          <TextField label="Full name" value={name} onChangeText={setName} autoComplete="name" error={show('name')} />
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            error={show('email')}
          />
          <TextField
            label="Phone (optional)"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            placeholder="+91"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            error={show('password')}
          />
          <View style={{ gap: space.sm }}>
            <Text style={type.label}>Blood group</Text>
            <BloodGroupPicker value={bloodGroup} onChange={setBloodGroup} />
            {show('bloodGroup') ? <Text style={styles.fieldError}>{errors.bloodGroup}</Text> : null}
          </View>
        </View>

        <Button title={INTRO[role].button} onPress={submit} loading={submitting} />

        <View style={styles.footer}>
          <Text style={type.body}>Already registered? </Text>
          <Link href="/login" style={styles.link}>
            Sign in
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fieldError: { fontSize: 12, color: colors.brandDark },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  link: { fontSize: 15, fontWeight: '700', color: colors.brand },
});
