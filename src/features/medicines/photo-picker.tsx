import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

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
          setProblem("MedApp can't use the camera. Allow it in your phone's settings, or choose a photo.");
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
      setProblem("Couldn't use that photo. Try another.");
    } finally {
      prepare(false);
    }
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: stacked ? 'column' : 'row', gap: spacing.sm }}>
        <Button
          label={preparing ? 'Preparing photo…' : hasPhoto ? 'Change photo' : 'Add photo'}
          variant="secondary"
          compact
          grow
          busy={preparing}
          disabled={disabled}
          onPress={() => setOpen(true)}
        />
        {hasPhoto && (
          <Button
            label="Remove photo"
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
          <Title size="heading" accent="pack">
            Photo of the pack
          </Title>
          <Message tone="muted">
            Only people in your group can see it. Take it so the name and expiry date can be read.
          </Message>
          <Button label="Take a photo" onPress={() => choose('camera')} />
          <Button label="Choose from gallery" variant="secondary" onPress={() => choose('library')} />
          <Button label="Cancel" variant="link" compact onPress={() => setOpen(false)} />
        </Sheet>
      )}
    </View>
  );
}
