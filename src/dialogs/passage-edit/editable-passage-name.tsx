import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {TagGrid} from '../../components/tag';
import {VisibleWhitespace} from '../../components/visible-whitespace';
import {Passage, Story, updatePassage} from '../../store/stories';
import {useUndoableStoriesContext} from '../../store/undoable-stories';
import './editable-passage-name.css';

export interface EditablePassageNameProps {
	passage: Passage;
	story: Story;
}

/**
 * The name in the title of the passage editor. Double-clicking it edits the
 * name in place (Enter accepts, Escape cancels); the rename button in the
 * toolbar keeps working as before.
 */
export const EditablePassageName: React.FC<EditablePassageNameProps> = ({
	passage,
	story
}) => {
	const {dispatch} = useUndoableStoriesContext();
	const {t} = useTranslation();
	const [editing, setEditing] = React.useState(false);
	const [value, setValue] = React.useState(passage.name);
	const input = React.useRef<HTMLInputElement>(null);

	React.useEffect(() => {
		if (editing) {
			input.current?.focus();
			input.current?.select();
		}
	}, [editing]);

	function problem(name: string) {
		if (name.trim() === '') {
			return t('components.renamePassageButton.emptyName');
		}

		if (story.passages.some(p => p.id !== passage.id && p.name === name)) {
			return t('components.renamePassageButton.nameAlreadyUsed');
		}

		return undefined;
	}

	function finish(accept: boolean) {
		if (accept && value !== passage.name && !problem(value)) {
			// Same as the rename button: links elsewhere are not recreated here.

			dispatch(
				updatePassage(story, passage, {name: value}, {dontUpdateOthers: true})
			);
		}

		setEditing(false);
	}

	if (!editing) {
		return (
			<span
				className="editable-passage-name"
				onDoubleClick={() => {
					setValue(passage.name);
					setEditing(true);
				}}
				title={t('dialogs.passageEdit.doubleClickRename')}
			>
				<TagGrid tags={passage.tags} tagColors={story.tagColors} />
				<VisibleWhitespace value={passage.name} />
			</span>
		);
	}

	const message = problem(value);

	return (
		<span className="editable-passage-name editing">
			<input
				aria-invalid={message ? true : undefined}
				aria-label={t('common.rename')}
				onBlur={() => finish(true)}
				onChange={e => setValue(e.target.value)}
				onClick={e => e.stopPropagation()}
				onKeyDown={e => {
					e.stopPropagation();

					if (e.key === 'Enter') {
						finish(true);
					} else if (e.key === 'Escape') {
						finish(false);
					}
				}}
				ref={input}
				title={message}
				type="text"
				value={value}
			/>
		</span>
	);
};
