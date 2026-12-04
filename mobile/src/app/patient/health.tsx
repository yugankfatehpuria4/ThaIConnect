import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button, Card, Notice, Pill, Screen, Segmented, TextField } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { space, type } from '@/lib/theme';

// ML predictions from a blood report (CBC): the same service the website uses
// (POST /patient/predictions/model → the AI service, or the backend's own
// clinical engine when that is down).

type Prediction = {
  predictions?: {
    anemiaBinary?: string;
    anemiaType?: string;
    predictedHemoglobin?: number;
    thalassaemiaScreen?: { flagged?: boolean; riskProbability?: number; recommendation?: string; disclaimer?: string };
  };
};

// The report values the model needs; the first seven are required.
const FIELDS = [
  { key: 'age', label: 'Age (years)', required: true },
  { key: 'hemoglobin', label: 'Hb (g/dL)', required: true },
  { key: 'rbc', label: 'RBC (million/µL)', required: true },
  { key: 'mcv', label: 'MCV (fL)', required: true },
  { key: 'mch', label: 'MCH (pg)', required: true },
  { key: 'mchc', label: 'MCHC (g/dL)', required: true },
  { key: 'rdw', label: 'RDW (%) · optional', required: false },
  { key: 'platelets', label: 'Platelets (×10³/µL) · optional', required: false },
] as const;

type FieldKey = (typeof FIELDS)[number]['key'];

const GENDERS = [
  { value: 'Female', label: 'Female' },
  { value: 'Male', label: 'Male' },
];

export default function HealthScreen() {
  const [values, setValues] = useState<Record<FieldKey, string>>({
    age: '', hemoglobin: '', rbc: '', mcv: '', mch: '', mchc: '', rdw: '', platelets: '',
  });
  const [gender, setGender] = useState('Female');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Prediction['predictions'] | null>(null);

  const missing = FIELDS.filter((f) => f.required && !values[f.key].trim());

  const run = async () => {
    if (missing.length) return setError(`Fill in: ${missing.map((f) => f.label).join(', ')}`);
    setLoading(true);
    setError(null);
    try {
      const body: Record<string, number | string> = { gender };
      for (const f of FIELDS) if (values[f.key].trim()) body[f.key] = Number(values[f.key]);
      const res = await api<Prediction>('/patient/predictions/model', { method: 'POST', body });
      setResult(res.predictions ?? null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const screen = result?.thalassaemiaScreen;

  return (
    <Screen>
      <View style={{ gap: space.xs, marginTop: space.sm }}>
        <Text style={type.title}>Health check</Text>
        <Text style={type.caption}>Enter the values from your latest blood report (CBC) to get ML predictions.</Text>
      </View>

      <Card>
        <Text style={type.label}>Gender</Text>
        <Segmented options={GENDERS} value={gender} onChange={setGender} />
        <View style={styles.grid}>
          {FIELDS.map((f) => (
            <View key={f.key} style={styles.cell}>
              <TextField
                label={f.label}
                value={values[f.key]}
                onChangeText={(text) => setValues((v) => ({ ...v, [f.key]: text }))}
                keyboardType="decimal-pad"
              />
            </View>
          ))}
        </View>
        <Button title="Run prediction" icon="analytics" onPress={run} loading={loading} />
        {error ? <Notice tone="brand" title="Could not run the prediction" body={error} /> : null}
      </Card>

      {result ? (
        <Card>
          <Text style={type.heading}>Results</Text>
          <Row label="Anaemia" value={result.anemiaBinary ?? '—'} />
          <Row label="Most likely pattern" value={result.anemiaType ?? '—'} />
          <Row
            label="Estimated Hb from the other values"
            value={typeof result.predictedHemoglobin === 'number' ? `${result.predictedHemoglobin.toFixed(1)} g/dL` : '—'}
          />
          {screen ? (
            <View style={{ gap: space.xs }}>
              <View style={styles.row}>
                <Text style={type.body}>Thalassaemia screen</Text>
                <Pill label={screen.flagged ? 'Needs testing' : 'Low risk'} tone={screen.flagged ? 'warning' : 'success'} />
              </View>
              {screen.recommendation ? <Text style={type.caption}>{screen.recommendation}</Text> : null}
            </View>
          ) : null}
          <Text style={type.caption}>
            {screen?.disclaimer || 'These are estimates from a model, not a diagnosis.'} Always confirm with your doctor.
          </Text>
        </Card>
      ) : null}
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={[type.body, { flex: 1 }]}>{label}</Text>
      <Text style={[type.body, { fontWeight: '700' }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: { width: '48%' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
});
