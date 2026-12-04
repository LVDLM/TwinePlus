import classNames from 'classnames';
import {deviceType} from 'detect-it';
import * as React from 'react';
import {DraggableCore, DraggableCoreProps} from 'react-draggable';
import {useTranslation} from 'react-i18next';
import {CardContent} from '../container/card';
import {SelectableCard} from '../container/card/selectable-card';
import {Passage, TagColors} from '../../store/stories';
import {TagStripe} from '../tag/tag-stripe';
import {passageIsEmpty} from '../../util/passage-is-empty';
import './passage-card.css';
import { TagBadges } from '../tag/tag-badges';
import {
	findSoundMarkers,
	soundRoleSymbols,
	textWithSoundSymbols
} from '../../util/story-sounds';
import {itemUses, itemUseSymbols, textWithItemSymbols} from '../../util/story-items';
import {sheetUses, sheetUseSymbols, textWithSheetSymbols} from '../../util/story-sheet';
import {isImagePassage} from '../../util/story-images';

export interface PassageCardProps {
	onEdit: (passage: Passage) => void;
	onDeselect: (passage: Passage) => void;
	onDragStart?: DraggableCoreProps['onStart'];
	onDrag?: DraggableCoreProps['onDrag'];
	onDragStop?: DraggableCoreProps['onStop'];
	onSelect: (passage: Passage, exclusive: boolean) => void;
	passage: Passage;
	tagColors: TagColors;
	tagDisplay: 'color' | 'name';
}

// Needs to fill a large-sized passage card.
const excerptLength = 400;

export const PassageCard: React.FC<PassageCardProps> = React.memo(props => {
	const {
		onDeselect,
		onDrag,
		onDragStart,
		onDragStop,
		onEdit,
		onSelect,
		passage,
		tagColors,
		tagDisplay
	} = props;
	const {t} = useTranslation();
	const className = React.useMemo(
		() =>
			classNames('passage-card', {
				empty: passageIsEmpty(passage),
				selected: passage.selected,
				[`tag-display-${tagDisplay}`]: true
			}),
		[passage, tagDisplay]
	);
	const container = React.useRef<HTMLDivElement>(null);
	const imagePassage = isImagePassage(passage);
	const sounds = React.useMemo(() => {
		if (imagePassage || !passage.text.includes('data-sonido')) {
			return undefined;
		}

		const markers = findSoundMarkers(passage.text);

		if (markers.length === 0) {
			return undefined;
		}

		const roles = Array.from(new Set(markers.map(marker => marker.role)));

		return {
			symbols: roles.map(role => soundRoleSymbols[role]).join(''),
			title: markers
				.map(marker =>
					marker.role === 'parar'
						? t('dialogs.passageEdit.visual.sound.roles.parar')
						: `${t(`dialogs.passageEdit.visual.sound.roles.${marker.role}`)}: ${marker.track}`
				)
				.join('\n')
		};
	}, [imagePassage, passage.text, t]);
	const items = React.useMemo(() => {
		if (imagePassage) {
			return undefined;
		}

		const uses = itemUses(passage.text);
		const sheet = sheetUses(passage.text);

		if (uses.length === 0 && sheet.length === 0) {
			return undefined;
		}

		return {
			symbols: Array.from(
				new Set([
					...uses.map(([use]) => itemUseSymbols[use]),
					...sheet.map(([use]) => sheetUseSymbols[use])
				])
			).join(''),
			title: [
				...uses.map(
					([use, name]) =>
						`${t(`dialogs.passageEdit.visual.item.chips.${use}`)}: ${name}`
				),
				...sheet.map(
					([use, name]) =>
						`${t(`dialogs.passageEdit.visual.sheet.chips.${use}`)}: ${name}`
				)
			].join('\n')
		};
	}, [imagePassage, passage.text, t]);
	const excerpt = React.useMemo(() => {
		// Embedded images show a thumbnail instead of their encoded data.

		if (imagePassage) {
			return (
				<span className="passage-card-image">
					<img alt="" draggable={false} src={passage.text} />
				</span>
			);
		}

		if (passage.text.length > 0) {
			return textWithSheetSymbols(
				textWithItemSymbols(textWithSoundSymbols(passage.text, ''), '')
			).substring(
				0,
				excerptLength
			);
		}

		return (
			<span className="placeholder">
				{t(
					deviceType === 'touchOnly'
						? 'components.passageCard.placeholderTouch'
						: 'components.passageCard.placeholderClick'
				)}
			</span>
		);
	}, [imagePassage, passage.text, t]);
	const style = React.useMemo(
		() => ({
			height: passage.height,
			left: passage.left,
			top: passage.top,
			width: passage.width
		}),
		[passage.height, passage.left, passage.top, passage.width]
	);
	const handleMouseDown = React.useCallback(
		(event: MouseEvent) => {
			// Shift- or control-clicking toggles our selected status, but doesn't
			// affect any other passage's selected status. If the shift or control key
			// was not held down and we were not already selected, we know the user
			// wants to select only this passage.

			if (event.shiftKey || event.ctrlKey) {
				if (passage.selected) {
					onDeselect(passage);
				} else {
					onSelect(passage, false);
				}
			} else if (!passage.selected) {
				onSelect(passage, true);
			}
		},
		[onDeselect, onSelect, passage]
	);
	const handleEdit = React.useCallback(
		() => onEdit(passage),
		[onEdit, passage]
	);
	const handleSelect = React.useCallback(
		(value: boolean, exclusive: boolean) => {
			onSelect(passage, exclusive);
		},
		[onSelect, passage]
	);

	return (
		<DraggableCore
			nodeRef={container}
			onMouseDown={handleMouseDown}
			onStart={onDragStart}
			onDrag={onDrag}
			onStop={onDragStop}
		>
			<div className={className} ref={container} style={style} data-passage-tags={passage.tags.join(' ')}>
				<SelectableCard
					highlighted={passage.highlighted}
					label={passage.name}
					onDoubleClick={handleEdit}
					onSelect={handleSelect}
					selected={passage.selected}
				>
					{tagDisplay === 'color' && <TagStripe tagColors={tagColors} tags={passage.tags} />}
					<h2>{passage.name}</h2>
					<CardContent>{excerpt}</CardContent>
					{sounds && (
						<span className="passage-card-sounds" title={sounds.title}>
							{sounds.symbols}
						</span>
					)}
					{items && (
						<span className="passage-card-items" title={items.title}>
							{items.symbols}
						</span>
					)}
					{tagDisplay === 'name' && <TagBadges tagColors={tagColors} tags={passage.tags} />}
				</SelectableCard>
			</div>
		</DraggableCore>
	);
});

PassageCard.displayName = 'PassageCard';
