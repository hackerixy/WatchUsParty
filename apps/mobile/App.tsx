import React from "react";
import { SafeAreaView, StatusBar, StyleSheet, Text, View } from "react-native";

export default function App() {
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <View style={styles.container}>
        <Text style={styles.brand}>WatchUsParty</Text>
        <Text style={styles.heading}>Watch together.</Text>
        <Text style={styles.copy}>Your shared screen starts here.</Text>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Coming together</Text>
          <Text style={styles.copy}>Sign in, create a party, or join with an invite code.</Text>
        </View>
        <Text style={styles.footer}>A new way to watch, together.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#090B12" },
  container: { flex: 1, justifyContent: "center", padding: 28 },
  brand: { color: "#A78BFA", fontSize: 17, fontWeight: "800", letterSpacing: 1 },
  heading: { color: "#FFFFFF", fontSize: 38, fontWeight: "800", marginTop: 20 },
  copy: { color: "#A6A9B8", fontSize: 15, lineHeight: 23, marginTop: 10 },
  card: { backgroundColor: "#171A27", borderRadius: 22, padding: 22, marginTop: 34, borderWidth: 1, borderColor: "#292D40" },
  cardTitle: { color: "#FFFFFF", fontSize: 19, fontWeight: "700" },
  footer: { color: "#686D80", textAlign: "center", marginTop: 48, fontSize: 12 }
});
