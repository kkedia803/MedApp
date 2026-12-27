import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { useStrings } from '@/i18n';
import { Button } from '@/components/button';
import { Message } from '@/components/message';
import { Sheet } from '@/components/sheet';
import { Title } from '@/components/title';
import { useTheme } from '@/theme/use-theme';

import { preparePhoto } from './photo-api';

type Props = {
  /** There is a photo now (stored or just chosen). */
  hasPhoto: boolean;
  /** A shrunk JPEG on the phone. */
  onChoose: (uri: string) => void;
  onRemove: () => void;
  /** True while a chosen photo is being shrunk; the form must not be saved then. */
  onPreparing?: (preparing: boolean) => void;
  disabled?: boolean;
};

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.9,
  allowsEditing: false,
  exif: false,
};

/** Take a photo of the pack, or choose one. Nothing is sent until the medicine is saved. */
export function PhotoPicker({ hasPhoto, onChoose, onRemove, onPreparing, disabled }: Props) {
  const t = useStrings();
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<string>();
  const { spacing } = useTheme();
  // With very large text two buttons do not fit side by side.
  const stacked = useWindowDimensions().fontScale > 1.3;

  function prepare(value: boolean) {
    setPreparing(value);
    onPreparing?.(value);
  }

  async function choose(source: 'camera' | 'library') {
    setOpen(false);
    setProblem(undefined);
    prepare(true);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setProblem(t.photo.noCamera);
          return;
        }
      }
      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync(OPTIONS)
          : await ImagePicker.launchImageLibraryAsync(OPTIONS);
      if (result.canceled) return;
      const asset = result.assets[0];
      onChoose(await preparePhoto(asset.uri, asset.width, asset.height));
    } catch {
      setProblem(t.photo.unusable);
    } finally {
      prepare(false);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: stacked ? 'column' : 'row', gap: spacing.sm }}>
        <Button
          label={preparing ? t.photo.preparing : hasPhoto ? t.photo.change : t.photo.add}
          variant="secondary"
          compact
          grow
          busy={preparing}
          disabled={disabled}
          onPress={() => setOpen(true)}
        />
        {hasPhoto && (
          <Button
            label={t.photo.remove}
            variant="quiet"
            compact
            disabled={disabled || preparing}
            onPress={() => {
              setProblem(undefined);
              onRemove();
            }}
          />
        )}
      </View>
      {problem && <Message tone="error">{problem}</Message>}
      {open && (
        <Sheet onClose={() => setOpen(false)}>
          <Title size="heading" accent={t.photo.titleAccent}>
            {t.photo.title}
          </Title>
          <Message tone="muted">
            {t.photo.who}
          </Message>
          <Button label={t.photo.take} onPress={() => choose('camera')} />
          <Button label={t.photo.gallery} variant="secondary" onPress={() => choose('library')} />
          <Button label={t.common.cancel} variant="link" compact onPress={() => setOpen(false)} />
        </Sheet>
      )}
    </View>
  );
}
