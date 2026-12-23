import { StyleSheet, Text, View } from 'react-native';

export default function Index() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Phone Dock</Text>
      <Text style={styles.note}>Setup works. Nothing to control yet.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  title: { color: '#F2F3F5', fontSize: 28, fontWeight: '600' },
  note: { color: '#9A9EA6', fontSize: 15 },
});
