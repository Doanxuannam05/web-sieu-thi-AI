import React from 'react';
import {
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADIUS } from '../theme/tokens';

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
  return (
    <View style={[styles.wrap, { height }]}>
      {React.createElement('iframe', {
        src: embedUrl,
        title: 'Google Maps',
        style: { width: '100%', height: '100%', border: 0 },
        loading: 'lazy',
        referrerPolicy: 'no-referrer-when-downgrade',
      })}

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
