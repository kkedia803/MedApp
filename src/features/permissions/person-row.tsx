import { Avatar } from '@/components/avatar';
import { ListRow } from '@/components/list-group';

type Props = { id: string; name: string; detail?: string; onPress: () => void };

/** One person in a list: their picture, name and a line about what they can do. */
export function PersonRow({ id, name, detail, onPress }: Props) {
  return <ListRow leading={<Avatar id={id} name={name} />} label={name} detail={detail} onPress={onPress} />;
}
