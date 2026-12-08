import * as React from 'react';
import {useTranslation} from 'react-i18next';
import useErrorBoundary from 'use-error-boundary';
import {ErrorMessage} from '../../components/error';
import {passageWithId, storyWithId, updatePassage} from '../../store/stories';
import {
	formatWithNameAndVersion,
	useStoryFormatsContext
} from '../../store/story-formats';
import {useUndoableStoriesContext} from '../../store/undoable-stories';
import {PassageText} from './passage-text';
import {PassageToolbar} from './passage-toolbar';
import {StoryFormatToolbar} from './story-format-toolbar';
import './passage-edit-contents.css';
import {usePrefsContext} from '../../store/prefs';
import {VisualToolbar} from './visual-toolbar';
import {ImagePassagePreview} from './image-passage-preview';
import {dialectForFormat} from '../../util/visual-markup';
import {displayableImageSrc, isImagePassage} from '../../util/story-images';
import {
	disableVisualDecorations,
	enableVisualDecorations
} from '../../codemirror/visual-decorations';
import {toggleWrap} from '../../codemirror/visual-commands';
import {storyTemplates, templateForPassage} from '../../util/story-templates';
import {dialectSyntax} from '../../util/visual-markup';
import {storySounds} from '../../util/story-sounds';
import {storyItems} from '../../util/story-items';
import {describeCondition} from '../../util/story-conditions';
import {storySheet} from '../../util/story-sheet';

export interface PassageEditContentsProps {
	disabled?: boolean;
	passageId: string;
	storyId: string;
}

export const PassageEditContents: React.FC<
	PassageEditContentsProps
> = props => {
	const {disabled, passageId, storyId} = props;
	const [storyFormatExtensionsEnabled, setStoryFormatExtensionsEnabled] =
		React.useState(true);
	const [editorCrashed, setEditorCrashed] = React.useState(false);
	const [cmEditor, setCmEditor] = React.useState<CodeMirror.Editor>();
	const {ErrorBoundary, error, reset: resetError} = useErrorBoundary();
	const {prefs} = usePrefsContext();
	const {dispatch, stories} = useUndoableStoriesContext();
	const {formats} = useStoryFormatsContext();
	const passage = passageWithId(stories, storyId, passageId);
	const story = storyWithId(stories, storyId);
	const storyFormat = formatWithNameAndVersion(
		formats,
		story.storyFormat,
		story.storyFormatVersion
	);
	const {t} = useTranslation();
	const imagePassage = isImagePassage(passage);
	const visual =
		prefs.useCodeMirror &&
		prefs.passageEditorMode === 'visual' &&
		!imagePassage;
	const dialect = dialectForFormat(story.storyFormat);
	const templates = React.useMemo(
		() => storyTemplates(story),
		[story.stylesheet]
	);
	const template = visual ? templateForPassage(templates, passage) : undefined;

	// Keep the latest story in a ref so image lookups see new image passages
	// without re-creating decorations on every passage text change.

	const storyRef = React.useRef(story);

	storyRef.current = story;

	const imageKey = React.useMemo(
		() =>
			story.passages
				.filter(isImagePassage)
				.map(p => `${p.id}:${p.name}:${p.text.length}`)
				.join('|'),
		[story.passages]
	);

	const soundNames = React.useMemo(
		() =>
			storySounds(story)
				.map(track => track.nombre)
				.join('\n'),
		[story.script]
	);

	const attributeNames = React.useMemo(
		() =>
			storySheet(story)
				.map(a => a.nombre)
				.join('\n'),
		[story.script]
	);
	const itemNames = React.useMemo(
		() =>
			storyItems(story)
				.map(item => item.nombre)
				.join('\n'),
		[story.script]
	);

	React.useEffect(() => {
		if (!cmEditor) {
			return;
		}

		if (visual) {
			enableVisualDecorations(cmEditor, {
				dialect,
				linkTargetLabel: t('dialogs.passageEdit.visual.linkGoesTo'),
				linkRemoveLabel: t('dialogs.passageEdit.visual.linkRemove'),
				soundLabel: (role, track) =>
					role === 'parar'
						? t('dialogs.passageEdit.visual.sound.roles.parar')
						: `${t(`dialogs.passageEdit.visual.sound.roles.${role}`)}: ${track}`,
				soundRemoveLabel: t('dialogs.passageEdit.visual.sound.remove'),
				soundExists: track => soundNames.split('\n').includes(track),
				itemLabel: (kind, item) =>
					['cambiar', 'prueba', 'dados', 'nombre', 'exito', 'fallo'].includes(
						kind
					)
						? kind === 'exito' || kind === 'fallo' || kind === 'nombre'
							? t(`dialogs.passageEdit.visual.sheet.chips.${kind}`)
							: `${t(`dialogs.passageEdit.visual.sheet.chips.${kind}`)}: ${item}`
						: kind === 'si'
							? `${t('dialogs.passageEdit.visual.item.chips.si')}: ${describeCondition(item)}`
							: kind === 'inicio' || kind === 'fin'
								? t(`dialogs.passageEdit.visual.item.chips.${kind}`)
								: `${t(`dialogs.passageEdit.visual.item.chips.${kind}`)}: ${item}`,
				attributeExists: attribute =>
					attributeNames.split('\n').includes(attribute),
				itemRemoveLabel: t('dialogs.passageEdit.visual.item.remove'),
				itemExists: item => itemNames.split('\n').includes(item),
				resolveImageSrc: src => displayableImageSrc(storyRef.current, src)
			});
		} else {
			disableVisualDecorations(cmEditor);
		}
	}, [
		attributeNames,
		cmEditor,
		dialect,
		imageKey,
		itemNames,
		soundNames,
		t,
		visual
	]);

	React.useEffect(() => {
		if (!cmEditor || !visual) {
			return;
		}

		const syntax = dialectSyntax(dialect);
		const keyMap = {
			'Ctrl-B': () => toggleWrap(cmEditor, syntax.bold),
			'Cmd-B': () => toggleWrap(cmEditor, syntax.bold),
			'Ctrl-I': () => toggleWrap(cmEditor, syntax.italic),
			'Cmd-I': () => toggleWrap(cmEditor, syntax.italic)
		};

		cmEditor.addKeyMap(keyMap);
		return () => cmEditor.removeKeyMap(keyMap);
	}, [cmEditor, dialect, visual]);

	React.useEffect(() => {
		if (error) {
			if (storyFormatExtensionsEnabled) {
				console.error(
					'Passage editor crashed, trying without format extensions',
					error
				);
				setStoryFormatExtensionsEnabled(false);
			} else {
				setEditorCrashed(true);
			}

			resetError();
		}
	}, [error, resetError, storyFormatExtensionsEnabled]);

	const handlePassageTextChange = React.useCallback(
		(text: string) => {
			dispatch(updatePassage(story, passage, {text}));
		},
		[dispatch, passage, story]
	);

	function handleExecCommand(name: string) {
		// A format toolbar command probably will affect the editor content. It
		// appears that react-codemirror2 can't maintain the selection properly in
		// all cases when this happens (particularly when using
		// `replaceSelection('something', 'around')`), so we take a snapshot
		// immediately after the command runs, let react-codemirror2 work, then
		// reapply the selection ASAP.

		if (!cmEditor) {
			throw new Error('No editor set');
		}

		cmEditor.execCommand(name);

		const selections = cmEditor.listSelections();

		Promise.resolve().then(() => cmEditor.setSelections(selections));
	}

	if (editorCrashed) {
		return (
			<ErrorMessage>{t('dialogs.passageEdit.editorCrashed')}</ErrorMessage>
		);
	}

	return (
		<div className="passage-edit-contents" aria-hidden={disabled}>
			<PassageToolbar
				disabled={disabled}
				editor={cmEditor}
				passage={passage}
				story={story}
				useCodeMirror={prefs.useCodeMirror}
				visual={visual}
			/>
			{visual && (
				<VisualToolbar
					dialect={dialect}
					disabled={disabled}
					editor={cmEditor}
					passage={passage}
					story={story}
					templates={templates}
				/>
			)}
			{!visual &&
				!imagePassage &&
				prefs.useCodeMirror &&
				storyFormatExtensionsEnabled && (
					<StoryFormatToolbar
						disabled={disabled}
						editor={cmEditor}
						onExecCommand={handleExecCommand}
						storyFormat={storyFormat}
					/>
				)}
			{imagePassage ? (
				<ImagePassagePreview passage={passage} />
			) : (
				<ErrorBoundary>
					<PassageText
						disabled={disabled}
						onChange={handlePassageTextChange}
						onEditorChange={setCmEditor}
						passage={passage}
						story={story}
						storyFormat={storyFormat}
						storyFormatExtensionsDisabled={!storyFormatExtensionsEnabled}
						template={template}
						visual={visual}
					/>
				</ErrorBoundary>
			)}
		</div>
	);
};
