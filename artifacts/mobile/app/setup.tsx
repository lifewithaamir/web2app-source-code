import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Modal,
  FlatList,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { Feather } from '@expo/vector-icons';
import { THEMES, DEFAULT_THEME_ID, getTheme, type ThemeId } from '@/constants/themes';
import { LANGUAGES } from '@/constants/languages';
import { saveAndLockConfig } from '@/constants/storage';
import appConfig from '../config';

const SWATCH_SIZE = 48;

export default function SetupScreen() {
  const insets = useSafeAreaInsets();
  const [selectedThemeId, setSelectedThemeId] = useState<ThemeId>(
    (appConfig.themeSettings.defaultTheme as ThemeId) ?? DEFAULT_THEME_ID,
  );
  const [selectedLang, setSelectedLang] = useState('en');
  const [url, setUrl] = useState('');
  const [brand, setBrand] = useState('');
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [showLangModal, setShowLangModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const theme = getTheme(selectedThemeId);
  const langObj = LANGUAGES.find(l => l.code === selectedLang)!;

  const pickLogo = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Please allow access to your photo library to pick a logo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });
    if (!result.canceled && result.assets[0]) {
      const src = result.assets[0].uri;
      try {
        const dest = (FileSystem.documentDirectory ?? '') + 'web2app_logo.jpg';
        await FileSystem.copyAsync({ from: src, to: dest });
        setLogoUri(dest);
      } catch {
        setLogoUri(src);
      }
    }
  }, []);

  const handleSave = useCallback(async () => {
    const trimmedUrl = url.trim();
    const trimmedBrand = brand.trim();
    if (!trimmedUrl) {
      Alert.alert('Required', 'Please enter your website URL.');
      return;
    }
    if (!trimmedBrand) {
      Alert.alert('Required', 'Please enter your company / brand name.');
      return;
    }
    let finalUrl = trimmedUrl;
    if (!/^https?:\/\//i.test(finalUrl)) finalUrl = 'https://' + finalUrl;

    setSaving(true);
    try {
      await saveAndLockConfig({
        url: finalUrl,
        brand: trimmedBrand,
        logo: logoUri,
        theme: selectedThemeId,
        language: selectedLang,
      });
      router.replace('/custom-splash' as any);
    } catch (e) {
      Alert.alert('Error', 'Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  }, [url, brand, logoUri, selectedThemeId, selectedLang]);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />

      {/* Themed header strip */}
      <View style={[styles.header, { backgroundColor: theme.bg, paddingTop: insets.top + 20 }]}>
        <View style={[styles.headerAccentBar, { backgroundColor: theme.accent }]} />
        <View style={styles.headerContent}>
          <View style={[styles.appIconBox, { borderColor: theme.accent }]}>
            <Feather name="smartphone" size={26} color={theme.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: theme.text }]}>{appConfig.appName}</Text>
            <Text style={[styles.headerSub, { color: theme.subtext }]}>
              Turn Your Website Into a Mobile App
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Language Selector */}
        <View style={styles.section}>
          <Text style={styles.label}>Language</Text>
          <TouchableOpacity
            style={styles.dropdown}
            onPress={() => setShowLangModal(true)}
            activeOpacity={0.8}
          >
            <Feather name="globe" size={18} color="#94a3b8" style={styles.inputIcon} />
            <Text style={styles.dropdownText}>{langObj.name}</Text>
            <Feather name="chevron-down" size={18} color="#64748b" />
          </TouchableOpacity>
        </View>

        {/* Website URL */}
        <View style={styles.section}>
          <Text style={styles.label}>Website URL *</Text>
          <View style={styles.inputRow}>
            <Feather name="link" size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={url}
              onChangeText={setUrl}
              placeholder="example.com"
              placeholderTextColor="#475569"
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="next"
            />
          </View>
        </View>

        {/* Brand Name */}
        <View style={styles.section}>
          <Text style={styles.label}>Company / Brand Name *</Text>
          <View style={styles.inputRow}>
            <Feather name="briefcase" size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.input}
              value={brand}
              onChangeText={setBrand}
              placeholder="My Company Name"
              placeholderTextColor="#475569"
              autoCapitalize="words"
              returnKeyType="done"
            />
          </View>
        </View>

        {/* Logo Picker */}
        <View style={styles.section}>
          <Text style={styles.label}>Splash Screen Logo</Text>
          <View style={styles.logoRow}>
            {logoUri ? (
              <Image source={{ uri: logoUri }} style={styles.logoPreview} />
            ) : (
              <View style={styles.logoPlaceholder}>
                <Feather name="image" size={28} color="#475569" />
              </View>
            )}
            <TouchableOpacity
              style={styles.logoPickerBtn}
              onPress={pickLogo}
              activeOpacity={0.8}
            >
              <Feather name="upload" size={16} color="#d4af37" />
              <Text style={styles.logoPickerText}>
                {logoUri ? 'Change Logo' : 'Pick from Gallery'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Theme Swatches */}
        <View style={styles.section}>
          <Text style={styles.label}>App Theme</Text>
          <View style={styles.swatchRow}>
            {THEMES.map(t => {
              const isSelected = t.id === selectedThemeId;
              return (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => setSelectedThemeId(t.id as ThemeId)}
                  activeOpacity={0.8}
                  style={[styles.swatchWrap, isSelected && { borderColor: '#d4af37', borderWidth: 2.5 }]}
                  accessibilityLabel={t.name}
                >
                  {/* Split circle: left = bg, right = accent */}
                  <View style={styles.swatch}>
                    <View style={[styles.swatchHalf, styles.swatchLeft, { backgroundColor: t.bg }]} />
                    <View style={[styles.swatchHalf, styles.swatchRight, { backgroundColor: t.accent }]} />
                  </View>
                  {isSelected && (
                    <View style={styles.swatchCheck}>
                      <Feather name="check" size={10} color="#0f172a" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
          {/* Theme name label */}
          <Text style={[styles.themeNameLabel, { color: theme.accent }]}>{theme.name}</Text>
        </View>

        {/* Live preview strip */}
        <View style={[styles.previewStrip, { backgroundColor: theme.bg }]}>
          <View style={[styles.previewBar, { backgroundColor: theme.accent }]} />
          <View style={styles.previewContent}>
            <Text style={[styles.previewTitle, { color: theme.text }]}>{brand || 'Your Brand'}</Text>
            <Text style={[styles.previewSub, { color: theme.subtext }]}>
              {url ? url.replace(/^https?:\/\//, '') : 'yourwebsite.com'}
            </Text>
          </View>
          <View style={[styles.previewBadge, { backgroundColor: theme.accent + '22' }]}>
            <View style={[styles.previewBadgeDot, { backgroundColor: theme.accent }]} />
            <Text style={[styles.previewBadgeText, { color: theme.accent }]}>READY TO LAUNCH</Text>
          </View>
        </View>

        {/* Save & Lock Button */}
        <TouchableOpacity
          style={[styles.saveBtn, { backgroundColor: theme.accent }]}
          onPress={handleSave}
          activeOpacity={0.85}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#0f172a" />
          ) : (
            <>
              <Feather name="lock" size={20} color="#0f172a" />
              <Text style={styles.saveBtnText}>SAVE & LOCK APPLICATION</Text>
            </>
          )}
        </TouchableOpacity>

        {/* Footer */}
        <Text style={styles.footer}>Developed by CH Aamir Habib</Text>
      </ScrollView>

      {/* Language Modal */}
      <Modal visible={showLangModal} animationType="slide" transparent onRequestClose={() => setShowLangModal(false)}>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowLangModal(false)}
        >
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom }]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Select Language</Text>
            <FlatList
              data={LANGUAGES}
              keyExtractor={item => item.code}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.langItem,
                    selectedLang === item.code && { backgroundColor: '#d4af3722' },
                  ]}
                  onPress={() => { setSelectedLang(item.code); setShowLangModal(false); }}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.langItemText,
                      selectedLang === item.code && { color: '#d4af37', fontWeight: '700' },
                    ]}
                  >
                    {item.name}
                  </Text>
                  {selectedLang === item.code && (
                    <Feather name="check" size={18} color="#d4af37" />
                  )}
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:            { flex: 1, backgroundColor: '#0f172a' },
  header:          { paddingHorizontal: 20, paddingBottom: 20 },
  headerAccentBar: { height: 3, width: 40, borderRadius: 2, marginBottom: 16 },
  headerContent:   { flexDirection: 'row', alignItems: 'center', gap: 14 },
  appIconBox:      { width: 52, height: 52, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  headerTitle:     { fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  headerSub:       { fontSize: 13, marginTop: 2 },
  scroll:          { flex: 1 },
  scrollContent:   { paddingHorizontal: 20, paddingTop: 24, gap: 20 },
  section:         { gap: 8 },
  label:           { fontSize: 12, fontWeight: '700', color: '#94a3b8', letterSpacing: 0.8, textTransform: 'uppercase' },
  dropdown:        { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 12, borderWidth: 1, borderColor: '#334155', paddingHorizontal: 14, height: 52 },
  dropdownText:    { flex: 1, color: '#f1f5f9', fontSize: 16 },
  inputRow:        { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e293b', borderRadius: 12, borderWidth: 1, borderColor: '#334155', paddingHorizontal: 14, height: 52 },
  inputIcon:       { marginRight: 10 },
  input:           { flex: 1, color: '#f1f5f9', fontSize: 16 },
  logoRow:         { flexDirection: 'row', alignItems: 'center', gap: 14 },
  logoPreview:     { width: 72, height: 72, borderRadius: 16, backgroundColor: '#1e293b' },
  logoPlaceholder: { width: 72, height: 72, borderRadius: 16, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155', borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  logoPickerBtn:   { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#1e293b', borderRadius: 12, borderWidth: 1, borderColor: '#d4af3740', paddingHorizontal: 16, paddingVertical: 12 },
  logoPickerText:  { color: '#d4af37', fontWeight: '600', fontSize: 14 },
  swatchRow:       { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  swatchWrap:      { width: SWATCH_SIZE + 8, height: SWATCH_SIZE + 8, borderRadius: (SWATCH_SIZE + 8) / 2, alignItems: 'center', justifyContent: 'center', borderColor: 'transparent', borderWidth: 2.5 },
  swatch:          { width: SWATCH_SIZE, height: SWATCH_SIZE, borderRadius: SWATCH_SIZE / 2, overflow: 'hidden', flexDirection: 'row' },
  swatchHalf:      { flex: 1, height: '100%' },
  swatchLeft:      {},
  swatchRight:     {},
  swatchCheck:     { position: 'absolute', bottom: 0, right: 0, width: 18, height: 18, borderRadius: 9, backgroundColor: '#d4af37', alignItems: 'center', justifyContent: 'center' },
  themeNameLabel:  { fontSize: 13, fontWeight: '700', marginTop: 4 },
  previewStrip:    { borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#1e293b' },
  previewBar:      { height: 4 },
  previewContent:  { paddingHorizontal: 16, paddingVertical: 12 },
  previewTitle:    { fontSize: 18, fontWeight: '700' },
  previewSub:      { fontSize: 12, marginTop: 2 },
  previewBadge:    { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#ffffff22' },
  previewBadgeDot: { width: 8, height: 8, borderRadius: 4 },
  previewBadgeText:{ fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  saveBtn:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: 14, height: 60, marginTop: 8 },
  saveBtnText:     { fontSize: 15, fontWeight: '900', color: '#0f172a', letterSpacing: 0.5 },
  footer:          { textAlign: 'center', color: '#475569', fontSize: 12, marginTop: 8 },
  footerAccent:    { textAlign: 'center', color: '#d4af3799', fontSize: 12, fontWeight: '700', marginBottom: 4 },
  // Modal
  modalOverlay:    { flex: 1, backgroundColor: '#00000088', justifyContent: 'flex-end' },
  modalSheet:      { backgroundColor: '#1e293b', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 12, maxHeight: '60%' },
  modalHandle:     { width: 40, height: 4, borderRadius: 2, backgroundColor: '#475569', alignSelf: 'center', marginBottom: 16 },
  modalTitle:      { fontSize: 18, fontWeight: '700', color: '#f1f5f9', paddingHorizontal: 20, marginBottom: 8 },
  langItem:        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderRadius: 8, marginHorizontal: 8 },
  langItemText:    { fontSize: 16, color: '#cbd5e1' },
});
