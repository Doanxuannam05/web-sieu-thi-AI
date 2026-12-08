import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS } from '../theme/tokens';
import { buildGoogleMapIframeHtml } from '../utils/maps';

export interface GoogleMapEmbedProps {
  embedUrl: string;
  externalUrl: string;
  height?: number;
}

export const GoogleMapEmbed: React.FC<GoogleMapEmbedProps> = ({
  embedUrl,
  externalUrl,
  height = 220,
}) => {
  const [loading, setLoading] = useState(true);

  return (
    <View style={[styles.wrap, { height }]}>
      <WebView
        source={{ html: buildGoogleMapIframeHtml(embedUrl) }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        originWhitelist={['*']}
        onLoadEnd={() => setLoading(false)}
      />

      {loading && (
        <View style={styles.loader}>
          <ActivityIndicator size="small" color={COLORS.primary} />
        </View>
      )}

      <TouchableOpacity
        style={styles.openBtn}
        onPress={() => Linking.openURL(externalUrl)}
        activeOpacity={0.85}
      >
        <Ionicons name="navigate-outline" size={13} color="#FFFFFF" />
        <Text style={styles.openText}>Mở Google Maps</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSoft,
    position: 'relative',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loader: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(241, 245, 249, 0.75)',
  },
  openBtn: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.9)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  openText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
});
