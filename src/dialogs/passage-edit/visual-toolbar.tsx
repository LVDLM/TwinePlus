import {
	IconBold,
	IconHeading,
	IconItalic,
	IconLayout,
	IconLink,
	IconSeparatorHorizontal
} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {IconButton} from '../../components/control/icon-button';
import {MenuButton} from '../../components/control/menu-button';
import {PromptButton} from '../../components/control/prompt-button';
import {createUntitledPassage, Passage, Story} from '../../store/stories';
import {useUndoableStoriesContext} from '../../store/undoable-stories';
import {
	imageFolder,
	imagePassages,
	imagePassageTag,
	safeFileName,
	uniqueFileName
} from '../../util/story-images';
import {dialectSyntax, MarkupDialect} from '../../util/visual-markup';
import {
	insertBlock,
	toggleHeading,
	toggleWrap
} from '../../codemirror/visual-commands';
import {InsertImageButton} from './insert-image-button';
import {InsertSoundButton} from './insert-sound-button';
import {
	findSoundMarkers,
	soundMarker,
	SoundRole
} from '../../util/story-sounds';
import {StorySoundsDialog} from '../story-sounds';
import {StoryItemsDialog} from '../story-items';
import {StorySheetDialog} from '../story-sheet';
import {InsertConditionButton} from './insert-condition-button';
import {InsertSheetButton, SheetChoice} from './insert-sheet-button';
import {
	sheetChangeMarker,
	sheetDiceMarker,
	sheetNameMarker,
	sheetTest
} from '../../util/story-sheet';
import {InsertItemButton, InsertItemChoice} from './insert-item-button';
import {
	hasStartMarker,
	itemGateClose,
	itemGateOpen,
	itemMarker,
	startMarker,
	withoutStartMarker
} from '../../util/story-items';
import {updatePassage} from '../../store/stories';
import {
	StoryTemplate,
	tagsWithTemplate,
	templateForPassage
} from '../../util/story-templates';
import {useDialogsContext} from '../context';
import {StoryTemplatesDialog} from '../story-templates';
import './visual-toolbar.css';

export interface VisualToolbarProps {
	dialect: MarkupDialect;
	disabled?: boolean;
	editor?: CodeMirror.Editor;
	passage: Passage;
	story: Story;
	templates: StoryTemplate[];
}

function escapeAttribute(value: string) {
	return value
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;');
}

export const VisualToolbar: React.FC<VisualToolbarProps> = props => {
	const {dialect, disabled, editor, passage, story, templates} = props;
	const {dispatch: dialogsDispatch} = useDialogsContext();
	const currentTemplate = templateForPassage(templates, passage);

	function openTemplates() {
		dialogsDispatch({
			type: 'addDialog',
			component: StoryTemplatesDialog,
			props: {storyId: story.id}
		});
	}

	function chooseTemplate(template: StoryTemplate) {
		dispatch(
			updatePassage(
				story,
				passage,
				{tags: tagsWithTemplate(passage.tags, template)},
				{dontUpdateOthers: true}
			),
			t('dialogs.passageEdit.visual.undoChangeTemplate')
		);
	}
	const [linkTarget, setLinkTarget] = React.useState('');
	const {dispatch} = useUndoableStoriesContext();
	const {t} = useTranslation();
	const syntax = dialectSyntax(dialect);

	function run(command: (editor: CodeMirror.Editor) => void) {
		if (!editor) {
			return;
		}

		command(editor);
		editor.focus();
	}

	function insertImage(src: string, alt: string) {
		run(editor => {
			const tag = `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(
				alt
			)}">`;

			editor.getDoc().replaceSelection(tag, 'end');
		});
	}

	function handleInsertFile(file: File, dataUri: string, alt: string) {
		const existing = imagePassages(story);

		// Reuse an identical image if it's already in the story.

		const duplicate = existing.find(p => p.text === dataUri);

		if (duplicate) {
			insertImage(duplicate.name, alt);
			return;
		}

		const fileName = uniqueFileName(
			safeFileName(file.name),
			existing.map(p => p.name.replace(imageFolder, ''))
		);
		const name = imageFolder + fileName;
		const action = createUntitledPassage(
			story,
			passage.left + passage.width * 2,
			passage.top + passage.height / 2
		);

		dispatch(
			{
				...action,
				props: {
					...action.props,
					name: story.passages.some(p => p.name === name)
						? uniqueFileName(
								name,
								story.passages.map(p => p.name)
							)
						: name,
					tags: [imagePassageTag],
					text: dataUri
				}
			},
			t('dialogs.passageEdit.visual.undoAddImage')
		);
		insertImage(name, alt);
	}

	function insertSound(role: SoundRole, track: string, fade: number) {
		run(editor => {
			const doc = editor.getDoc();

			// A passage has one background music, one event music and one stop.
			// Inserting another replaces the old one instead of piling up.

			if (role !== 'efecto') {
				const old = findSoundMarkers(doc.getValue()).filter(
					marker => marker.role === role
				);

				editor.operation(() => {
					for (const marker of old.reverse()) {
						doc.replaceRange(
							'',
							doc.posFromIndex(marker.from),
							doc.posFromIndex(marker.to)
						);
					}
				});
			}

			doc.replaceSelection(soundMarker(role, track, fade), 'end');
		});
	}

	function insertItem(choice: InsertItemChoice, item: string, gray: boolean) {
		run(editor => {
			const doc = editor.getDoc();

			if (choice === 'dar' || choice === 'quitar') {
				doc.replaceSelection(itemMarker(choice, item), 'end');
				return;
			}

			// Content that depends on an item wraps the selection, or a
			// placeholder the author can then replace.

			const selected =
				doc.getSelection() || t('dialogs.passageEdit.visual.item.placeholder');
			const open = itemGateOpen(choice, item, gray);
			const from = doc.getCursor('from');
			const start = doc.indexFromPos(from) + open.length;

			doc.replaceSelection(open + selected + itemGateClose, 'end');
			doc.setSelection(
				doc.posFromIndex(start),
				doc.posFromIndex(start + selected.length)
			);
		});
	}

	function insertSheet(
		choice: SheetChoice,
		attribute: string,
		value: string,
		spend: boolean
	) {
		run(editor => {
			const doc = editor.getDoc();

			if (choice === 'cambiar') {
				doc.replaceSelection(sheetChangeMarker(attribute, value), 'end');
			} else if (choice === 'nombre') {
				doc.replaceSelection(sheetNameMarker(), 'end');
			} else if (choice === 'inicio') {
				doc.replaceSelection(startMarker, 'end');

				// The sheet appears where the marker is, so take it off the start
				// passage, where it was added automatically.

				const start = story.passages.find(p => p.id === story.startPassage);

				if (start && start.id !== passage.id && hasStartMarker(start.text)) {
					dispatch(
						updatePassage(story, start, {text: withoutStartMarker(start.text)})
					);
				}
			} else if (choice === 'dados') {
				doc.replaceSelection(sheetDiceMarker(value), 'end');
			} else {
				doc.replaceSelection(
					sheetTest(
						attribute,
						spend,
						t('dialogs.passageEdit.visual.sheet.successText'),
						t('dialogs.passageEdit.visual.sheet.failureText')
					),
					'end'
				);
			}
		});
	}

	function insertCondition(condition: string, gray: boolean) {
		run(editor => {
			const doc = editor.getDoc();
			const selected =
				doc.getSelection() ||
				t('dialogs.passageEdit.visual.condition.placeholder');
			const open = itemGateOpen('si', condition, gray);
			const start = doc.indexFromPos(doc.getCursor('from')) + open.length;

			doc.replaceSelection(open + selected + itemGateClose, 'end');
			doc.setSelection(
				doc.posFromIndex(start),
				doc.posFromIndex(start + selected.length)
			);
		});
	}

	function openSheet() {
		dialogsDispatch({
			type: 'addDialog',
			component: StorySheetDialog,
			props: {storyId: story.id}
		});
	}

	function openItems() {
		dialogsDispatch({
			type: 'addDialog',
			component: StoryItemsDialog,
			props: {storyId: story.id}
		});
	}

	function openSounds() {
		dialogsDispatch({
			type: 'addDialog',
			component: StorySoundsDialog,
			props: {storyId: story.id}
		});
	}

	function handleInsertLink(target: string) {
		run(editor => {
			const doc = editor.getDoc();
			const cleanTarget = target.trim();
			let selected = doc.getSelection();

			// An image is shown as a single chip: with the cursor on it (or right
			// after it) and nothing selected, the link wraps the picture.

			if (!selected) {
				const cursor = doc.getCursor();
				const line = doc.getLine(cursor.line);
				const images = /<img\b[^>]*>|!\[[^\]]*\]\([^)]*\)/g;
				let found = images.exec(line);

				while (found) {
					const end = found.index + found[0].length;

					if (cursor.ch >= found.index && cursor.ch <= end) {
						doc.setSelection(
							{line: cursor.line, ch: found.index},
							{line: cursor.line, ch: end}
						);
						selected = found[0];
						break;
					}

					found = images.exec(line);
				}
			}

			doc.replaceSelection(
				selected && selected !== cleanTarget
					? `[[${selected}->${cleanTarget}]]`
					: `[[${cleanTarget}]]`,
				'end'
			);
		});
		setLinkTarget('');
	}

	return (
		<div className="visual-toolbar">
			<ButtonBar>
				<IconButton
					disabled={disabled}
					icon={<IconBold />}
					label={t('dialogs.passageEdit.visual.bold')}
					onClick={() => run(editor => toggleWrap(editor, syntax.bold))}
				/>
				<IconButton
					disabled={disabled}
					icon={<IconItalic />}
					label={t('dialogs.passageEdit.visual.italic')}
					onClick={() => run(editor => toggleWrap(editor, syntax.italic))}
				/>
				<MenuButton
					disabled={disabled}
					icon={<IconHeading />}
					items={[1, 2, 3].map(level => ({
						label: t('dialogs.passageEdit.visual.headingLevel', {level}),
						onClick: () =>
							run(editor => toggleHeading(editor, syntax.heading, level))
					}))}
					label={t('dialogs.passageEdit.visual.heading')}
				/>
				<IconButton
					disabled={disabled}
					icon={<IconSeparatorHorizontal />}
					label={t('dialogs.passageEdit.visual.separator')}
					onClick={() => run(editor => insertBlock(editor, '---'))}
				/>
				<PromptButton
					disabled={disabled}
					icon={<IconLink />}
					label={t('dialogs.passageEdit.visual.link')}
					onChange={e => setLinkTarget(e.target.value)}
					onSubmit={handleInsertLink}
					prompt={t('dialogs.passageEdit.visual.linkPrompt')}
					submitLabel={t('dialogs.passageEdit.visual.insert')}
					validate={value => ({
						valid: value.trim() !== '',
						message:
							value.trim() === ''
								? t('dialogs.passageEdit.visual.linkEmpty')
								: undefined
					})}
					value={linkTarget}
				/>
				<MenuButton
					disabled={disabled}
					icon={<IconLayout />}
					items={[
						...templates.map(template => ({
							checkable: true as const,
							checked: template.id === currentTemplate?.id,
							label: template.isDefault
								? `${template.name} (${t('dialogs.storyTemplates.default')})`
								: template.name,
							onClick: () => chooseTemplate(template)
						})),
						...(templates.length > 0 ? [{separator: true as const}] : []),
						{
							label: t('dialogs.passageEdit.visual.manageTemplates'),
							onClick: openTemplates
						}
					]}
					label={
						currentTemplate
							? t('dialogs.passageEdit.visual.templateNamed', {
									name: currentTemplate.name
								})
							: t('dialogs.passageEdit.visual.template')
					}
				/>
				<InsertImageButton
					disabled={disabled}
					onInsertFile={handleInsertFile}
					onInsertUrl={(url, alt) => insertImage(url, alt)}
					story={story}
				/>
				<InsertSoundButton
					disabled={disabled}
					onInsert={insertSound}
					onOpenLibrary={openSounds}
					story={story}
				/>
				<InsertItemButton
					disabled={disabled}
					onInsert={insertItem}
					onOpenLibrary={openItems}
					story={story}
				/>
				<InsertConditionButton
					disabled={disabled}
					onInsert={insertCondition}
					story={story}
				/>
				<InsertSheetButton
					disabled={disabled}
					onInsert={insertSheet}
					onOpenLibrary={openSheet}
					story={story}
				/>
			</ButtonBar>
		</div>
	);
};
