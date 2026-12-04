import { useState } from 'react';
import { Text, View } from 'react-native';
import { BloodGroupPicker } from '@/components/BloodGroupPicker';
import { Button, Card, Notice, Pill, Screen } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { space, type, type BloodGroup } from '@/lib/theme';
import { useAuth } from '@/state/auth';

export default function PatientProfileScreen() {
  const { user, locationStatus, updateProfile, enableLocation, signOut } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const changeGroup = async (group: BloodGroup) => {
    if (group === user?.bloodGroup) return;
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ bloodGroup: group });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const locationShared = locationStatus === 'shared' || Boolean(user?.location);

  return (
    <Screen>
      <View style={{ gap: 2, marginTop: space.sm }}>
        <Text style={type.title}>{user?.name}</Text>
        <Text style={type.caption}>{user?.email} · Patient</Text>
      </View>

      <Card>
        <Text style={type.heading}>Blood group</Text>
        <Text style={type.caption}>Used to find donors who can give to you.</Text>
        <BloodGroupPicker value={user?.bloodGroup} onChange={(g) => void changeGroup(g)} />
        {saving ? <Text style={type.caption}>Saving…</Text> : null}
        {error ? <Notice tone="brand" title="Could not update" body={error} /> : null}
      </Card>

      <Card>
        <Text style={type.heading}>This device</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={type.body}>Location shared</Text>
          <Pill label={locationShared ? 'Yes' : 'No'} tone={locationShared ? 'success' : 'warning'} />
        </View>
        {!locationShared ? <Button title="Share location" variant="secondary" icon="location" onPress={() => void enableLocation()} /> : null}
        <Text style={type.caption}>Server: {API_URL || 'not configured'}</Text>
      </Card>

      <Button
        title="Sign out"
        variant="danger"
        icon="log-out-outline"
        loading={signingOut}
        onPress={() => {
          setSigningOut(true);
          void signOut();
        }}
      />
    </Screen>
  );
}
