import {
	IconArrowDown,
	IconArrowUp,
	IconCopy,
	IconPencil,
	IconPlus,
	IconStar,
	IconTrash
} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {DialogCard} from '../../components/container/dialog-card';
import {IconButton} from '../../components/control/icon-button';
import {PromptButton} from '../../components/control/prompt-button';
import {TemplatePreview} from '../../components/story-template/template-preview';
import {
	applyStoryTemplates,
	storyWithId,
	useStoriesContext
} from '../../store/stories';
import {displayableImageSrc} from '../../util/story-images';
import {menuItemType, menuItemTypes} from '../../util/story-template-menu';
import {
	templateStyle,
	TemplateStyleId,
	templateStyles
} from '../../util/story-template-styles';
import {
	defaultTemplate,
	parseTemplates,
	StoryTemplate,
	templateIdFromName,
	TemplateMenuItem
} from '../../util/story-templates';
import {dialectForFormat} from '../../util/visual-markup';
import {DialogComponentProps} from '../dialogs.types';
import './story-templates.css';

export interface StoryTemplatesDialogProps extends DialogComponentProps {
	storyId: string;
}

/* Small form controls used only here. */

const Field: React.FC<{label: string; children: React.ReactNode}> = ({
	children,
	label
}) => (
	<label className="template-field">
		<span className="template-field-label">{label}</span>
		<span className="template-field-control">{children}</span>
	</label>
);

const ColorField: React.FC<{
	label: string;
	value: string;
	onChange: (value: string) => void;
	disabled?: boolean;
}> = ({disabled, label, onChange, value}) => (
	<Field label={label}>
		<input
			disabled={disabled}
			onChange={e => onChange(e.target.value)}
			type="color"
			value={value}
		/>
		<input
			className="template-color-text"
			disabled={disabled}
			onChange={e => onChange(e.target.value)}
			spellCheck={false}
			type="text"
			value={value}
		/>
	</Field>
);

const NumberField: React.FC<{
	label: string;
	value: number;
	onChange: (value: number) => void;
	min: number;
	max: number;
	step?: number;
	unit?: string;
}> = ({label, max, min, onChange, step, unit, value}) => (
	<Field label={label}>
		<input
			max={max}
			min={min}
			onChange={e => onChange(Number(e.target.value))}
			step={step ?? 1}
			type="range"
			value={value}
		/>
		<input
			className="template-number"
			max={max}
			min={min}
			onChange={e =>
				e.target.value !== '' && onChange(Number(e.target.value))
			}
			step={step ?? 1}
			type="number"
			value={value}
		/>
		{unit && <span className="template-unit">{unit}</span>}
	</Field>
);

function SelectField<T extends string>(props: {
	label: string;
	value: T;
	onChange: (value: T) => void;
	options: {value: T; label: string}[];
}) {
	return (
		<Field label={props.label}>
			<select
				onChange={e => props.onChange(e.target.value as T)}
				value={props.value}
			>
				{props.options.map(option => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
		</Field>
	);
}

const CheckField: React.FC<{
	label: string;
	value: boolean;
	onChange: (value: boolean) => void;
}> = ({label, onChange, value}) => (
	<label className="template-field template-check">
		<input
			checked={value}
			onChange={e => onChange(e.target.checked)}
			type="checkbox"
		/>
		<span>{label}</span>
	</label>
);

const TextField: React.FC<{
	label: string;
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
}> = ({label, onChange, placeholder, value}) => (
	<Field label={label}>
		<input
			className="template-text"
			onChange={e => onChange(e.target.value)}
			placeholder={placeholder}
			type="text"
			value={value}
		/>
	</Field>
);

const Section: React.FC<{title: string; children: React.ReactNode}> = ({
	children,
	title
}) => (
	<fieldset className="template-section">
		<legend>{title}</legend>
		{children}
	</fieldset>
);

/** A new template with a style's values, used for the empty-state choices. */
function templateWithStyle(id: TemplateStyleId): StoryTemplate {
	const style = templateStyle(id);

	return defaultTemplate({
		...style.preset,
		id: `estilo-${style.id}`,
		name: id === 'sencillo' ? 'Normal' : style.name,
		style: style.id,
		menuItems: style.defaultMenuItems ?? []
	});
}

function uniqueId(name: string, templates: StoryTemplate[]) {
	const base = templateIdFromName(name);
	let id = base;
	let suffix = 2;

	while (templates.some(t => t.id === id)) {
		id = `${base}-${suffix++}`;
	}

	return id;
}

export const StoryTemplatesDialog: React.FC<StoryTemplatesDialogProps> = props => {
	const {storyId, ...other} = props;
	const {dispatch, stories} = useStoriesContext();
	const story = storyWithId(stories, storyId);
	const [templates, setTemplates] = React.useState(() =>
		parseTemplates(story.stylesheet)
	);
	const [selectedId, setSelectedId] = React.useState(
		() => templates.find(t => t.isDefault)?.id ?? templates[0]?.id
	);
	const [newName, setNewName] = React.useState('');
	const [renameValue, setRenameValue] = React.useState('');
	const dirty = React.useRef(false);
	const storyRef = React.useRef(story);
	const templatesRef = React.useRef(templates);
	const {t} = useTranslation();
	const dialect = dialectForFormat(story.storyFormat);
	const selected = templates.find(t => t.id === selectedId) ?? templates[0];

	storyRef.current = story;
	templatesRef.current = templates;

	// Save changes shortly after they stop, so dragging a slider doesn't save
	// on every pixel.

	React.useEffect(() => {
		if (!dirty.current) {
			return;
		}

		const timeout = window.setTimeout(() => {
			dispatch(applyStoryTemplates(storyRef.current, templates));
			dirty.current = false;
		}, 300);

		return () => window.clearTimeout(timeout);
	}, [dispatch, templates]);

	// Bring the generated CSS and menu passage up to date when the dialog
	// opens, in case they were made by an older version of the editor.

	React.useEffect(() => {
		if (templatesRef.current.length > 0) {
			dispatch(applyStoryTemplates(storyRef.current, templatesRef.current));
		}
	}, [dispatch]);

	// Save anything pending when the dialog closes.

	React.useEffect(
		() => () => {
			if (dirty.current) {
				dispatch(applyStoryTemplates(storyRef.current, templatesRef.current));
			}
		},
		[]
	);

	function change(next: StoryTemplate[]) {
		dirty.current = true;
		setTemplates(next);
	}

	function update(props: Partial<StoryTemplate>) {
		if (!selected) {
			return;
		}

		change(templates.map(t => (t.id === selected.id ? {...t, ...props} : t)));
	}

	function applyStyle(id: TemplateStyleId) {
		if (!selected) {
			return;
		}

		const style = templateStyle(id);
		let preset = style.preset;

		if (!preset) {
			// Back to the plain look of a new template.
			// eslint-disable-next-line @typescript-eslint/no-unused-vars
			const {extraCss, id: _id, isDefault, menuItems, name, ...plain} =
				defaultTemplate();

			preset = plain;
		}

		update({
			...preset,
			style: style.id,
			menuItems:
				selected.menuItems.length === 0 && style.defaultMenuItems
					? style.defaultMenuItems
					: selected.menuItems
		});
	}

	function updateItem(index: number, props: Partial<TemplateMenuItem>) {
		if (!selected) {
			return;
		}

		update({
			menuItems: selected.menuItems.map((item, i) =>
				i === index ? {...item, ...props} : item
			)
		});
	}

	function moveItem(index: number, offset: number) {
		if (!selected) {
			return;
		}

		const items = [...selected.menuItems];
		const [item] = items.splice(index, 1);

		items.splice(index + offset, 0, item);
		update({menuItems: items});
	}

	function addTemplate(name: string, base?: StoryTemplate) {
		const template: StoryTemplate = {
			...(base ?? defaultTemplate()),
			id: uniqueId(name, templates),
			isDefault: templates.length === 0,
			name
		};

		change([...templates, template]);
		setSelectedId(template.id);
	}

	function deleteSelected() {
		if (!selected) {
			return;
		}

		let next = templates.filter(t => t.id !== selected.id);

		if (selected.isDefault && next.length > 0) {
			next = next.map((t, i) => (i === 0 ? {...t, isDefault: true} : t));
		}

		change(next);
		setSelectedId(next[0]?.id);
	}

	function makeDefault() {
		if (!selected) {
			return;
		}

		change(templates.map(t => ({...t, isDefault: t.id === selected.id})));
	}

	const resolveImageSrc = React.useCallback(
		(src: string) => displayableImageSrc(storyRef.current, src),
		[]
	);

	return (
		<DialogCard
			{...other}
			className="story-templates-dialog"
			headerLabel={t('dialogs.storyTemplates.title')}
			maximizable
		>
			<div className="story-templates-content">
				{dialect === 'markdown' && (
					<p className="story-templates-warning">
						{t('dialogs.storyTemplates.unsupportedFormat', {
							format: story.storyFormat
						})}
					</p>
				)}
				<ButtonBar>
					{templates.length > 0 && (
						<select
							aria-label={t('dialogs.storyTemplates.template')}
							className="story-templates-select"
							onChange={e => setSelectedId(e.target.value)}
							value={selected?.id}
						>
							{templates.map(template => (
								<option key={template.id} value={template.id}>
									{template.name}
									{template.isDefault
										? ` (${t('dialogs.storyTemplates.default')})`
										: ''}
								</option>
							))}
						</select>
					)}
					<PromptButton
						icon={<IconPlus />}
						label={t('dialogs.storyTemplates.new')}
						onChange={e => setNewName(e.target.value)}
						onSubmit={name => {
							addTemplate(name.trim());
							setNewName('');
						}}
						prompt={t('dialogs.storyTemplates.newPrompt')}
						submitLabel={t('common.create')}
						validate={value =>
							value.trim() === ''
								? {valid: false, message: t('dialogs.storyTemplates.emptyName')}
								: {valid: true}
						}
						value={newName}
					/>
					{selected && (
						<>
							<IconButton
								icon={<IconCopy />}
								label={t('common.duplicate')}
								onClick={() =>
									addTemplate(
										t('dialogs.storyTemplates.copyName', {name: selected.name}),
										selected
									)
								}
							/>
							<PromptButton
								icon={<IconPencil />}
								label={t('common.rename')}
								onChange={e => setRenameValue(e.target.value)}
								onSubmit={name => update({name: name.trim()})}
								prompt={t('common.renamePrompt', {name: selected.name})}
								submitLabel={t('common.rename')}
								validate={value =>
									value.trim() === ''
										? {
												valid: false,
												message: t('dialogs.storyTemplates.emptyName')
										  }
										: {valid: true}
								}
								value={renameValue}
							/>
							<IconButton
								disabled={selected.isDefault}
								icon={<IconStar />}
								label={t('dialogs.storyTemplates.makeDefault')}
								onClick={makeDefault}
							/>
							<IconButton
								icon={<IconTrash />}
								label={t('common.delete')}
								onClick={deleteSelected}
								variant="danger"
							/>
						</>
					)}
				</ButtonBar>

				{!selected ? (
					<div className="story-templates-empty">
						<p>{t('dialogs.storyTemplates.empty')}</p>
						<p>{t('dialogs.storyTemplates.chooseStyle')}</p>
						<div className="story-templates-style-choices">
							{templateStyles.map(style => {
								const template = templateWithStyle(style.id);

								return (
									<div className="story-templates-style-choice" key={style.id}>
										<div className="story-templates-preview">
											<TemplatePreview
												resolveImageSrc={resolveImageSrc}
												template={template}
											/>
										</div>
										<strong>{style.name}</strong>
										<span className="story-templates-hint">
											{style.description}
										</span>
										<IconButton
											icon={<IconPlus />}
											label={t('dialogs.storyTemplates.useStyle')}
											onClick={() => addTemplate(template.name, template)}
											variant="primary"
										/>
									</div>
								);
							})}
						</div>
					</div>
				) : (
					<>
						<p className="story-templates-hint">
							{selected.isDefault
								? t('dialogs.storyTemplates.defaultHint')
								: t('dialogs.storyTemplates.taggedHint', {
										tag: `plantilla-${selected.id}`
								  })}
						</p>
						<Section title={t('dialogs.storyTemplates.sections.style')}>
							<SelectField
								label={t('dialogs.storyTemplates.fields.style')}
								onChange={applyStyle}
								options={templateStyles.map(style => ({
									value: style.id,
									label: style.name
								}))}
								value={templateStyle(selected.style).id}
							/>
							<p className="story-templates-hint">
								{templateStyle(selected.style).description}{' '}
								{t('dialogs.storyTemplates.styleHint')}
							</p>
						</Section>
						<div className="story-templates-preview">
							<TemplatePreview
								resolveImageSrc={resolveImageSrc}
								template={selected}
							/>
						</div>

						<Section title={t('dialogs.storyTemplates.sections.page')}>
							<ColorField
								label={t('dialogs.storyTemplates.fields.pageBackground')}
								onChange={pageBackground => update({pageBackground})}
								value={selected.pageBackground}
							/>
							<TextField
								label={t('dialogs.storyTemplates.fields.pageBackgroundImage')}
								onChange={pageBackgroundImage => update({pageBackgroundImage})}
								placeholder="img/fondo.jpg o https://…"
								value={selected.pageBackgroundImage}
							/>
							<CheckField
								label={t('dialogs.storyTemplates.fields.hideFormatSidebar')}
								onChange={hideFormatSidebar => update({hideFormatSidebar})}
								value={selected.hideFormatSidebar}
							/>
						</Section>

						<Section title={t('dialogs.storyTemplates.sections.box')}>
							<CheckField
								label={t('dialogs.storyTemplates.fields.boxTransparent')}
								onChange={boxTransparent => update({boxTransparent})}
								value={selected.boxTransparent}
							/>
							<ColorField
								disabled={selected.boxTransparent}
								label={t('dialogs.storyTemplates.fields.boxBackground')}
								onChange={boxBackground => update({boxBackground})}
								value={selected.boxBackground}
							/>
							<NumberField
								label={t('dialogs.storyTemplates.fields.maxWidth')}
								max={1400}
								min={300}
								onChange={maxWidth => update({maxWidth})}
								step={10}
								unit="px"
								value={selected.maxWidth}
							/>
							<NumberField
								label={t('dialogs.storyTemplates.fields.padding')}
								max={96}
								min={0}
								onChange={padding => update({padding})}
								unit="px"
								value={selected.padding}
							/>
							<SelectField
								label={t('dialogs.storyTemplates.fields.borderStyle')}
								onChange={borderStyle => update({borderStyle})}
								options={(
									['none', 'solid', 'double', 'dashed', 'dotted'] as const
								).map(value => ({
									value,
									label: t(`dialogs.storyTemplates.borderStyles.${value}`)
								}))}
								value={selected.borderStyle}
							/>
							{selected.borderStyle !== 'none' && (
								<>
									<NumberField
										label={t('dialogs.storyTemplates.fields.borderWidth')}
										max={20}
										min={0}
										onChange={borderWidth => update({borderWidth})}
										unit="px"
										value={selected.borderWidth}
									/>
									<ColorField
										label={t('dialogs.storyTemplates.fields.borderColor')}
										onChange={borderColor => update({borderColor})}
										value={selected.borderColor}
									/>
								</>
							)}
							<NumberField
								label={t('dialogs.storyTemplates.fields.borderRadius')}
								max={48}
								min={0}
								onChange={borderRadius => update({borderRadius})}
								unit="px"
								value={selected.borderRadius}
							/>
							<CheckField
								label={t('dialogs.storyTemplates.fields.shadow')}
								onChange={shadow => update({shadow})}
								value={selected.shadow}
							/>
						</Section>

						<Section title={t('dialogs.storyTemplates.sections.text')}>
							<SelectField
								label={t('dialogs.storyTemplates.fields.font')}
								onChange={font => update({font})}
								options={(['serif', 'sans', 'mono', 'custom'] as const).map(
									value => ({
										value,
										label: t(`dialogs.storyTemplates.fonts.${value}`)
									})
								)}
								value={selected.font}
							/>
							{selected.font === 'custom' && (
								<TextField
									label={t('dialogs.storyTemplates.fields.customFont')}
									onChange={customFont => update({customFont})}
									placeholder="Garamond"
									value={selected.customFont}
								/>
							)}
							{selected.font === 'custom' && (
								<CheckField
									label={t('dialogs.storyTemplates.fields.googleFont')}
									onChange={googleFont => update({googleFont})}
									value={selected.googleFont}
								/>
							)}
							<NumberField
								label={t('dialogs.storyTemplates.fields.fontSize')}
								max={32}
								min={10}
								onChange={fontSize => update({fontSize})}
								unit="px"
								value={selected.fontSize}
							/>
							<NumberField
								label={t('dialogs.storyTemplates.fields.lineHeight')}
								max={2.5}
								min={1}
								onChange={lineHeight => update({lineHeight})}
								step={0.05}
								value={selected.lineHeight}
							/>
							<SelectField
								label={t('dialogs.storyTemplates.fields.textAlign')}
								onChange={textAlign => update({textAlign})}
								options={(['left', 'justify', 'center'] as const).map(
									value => ({
										value,
										label: t(`dialogs.storyTemplates.alignments.${value}`)
									})
								)}
								value={selected.textAlign}
							/>
							<ColorField
								label={t('dialogs.storyTemplates.fields.textColor')}
								onChange={textColor => update({textColor})}
								value={selected.textColor}
							/>
							<ColorField
								label={t('dialogs.storyTemplates.fields.linkColor')}
								onChange={linkColor => update({linkColor})}
								value={selected.linkColor}
							/>
							<ColorField
								label={t('dialogs.storyTemplates.fields.linkHoverColor')}
								onChange={linkHoverColor => update({linkHoverColor})}
								value={selected.linkHoverColor}
							/>
						</Section>

						<Section title={t('dialogs.storyTemplates.sections.menu')}>
							<SelectField
								label={t('dialogs.storyTemplates.fields.menuPosition')}
								onChange={menuPosition => update({menuPosition})}
								options={(['none', 'top', 'left', 'right'] as const).map(
									value => ({
										value,
										label: t(`dialogs.storyTemplates.menuPositions.${value}`)
									})
								)}
								value={selected.menuPosition}
							/>
							{selected.menuPosition !== 'none' && (
								<>
									<ColorField
										label={t('dialogs.storyTemplates.fields.menuBackground')}
										onChange={menuBackground => update({menuBackground})}
										value={selected.menuBackground}
									/>
									<ColorField
										label={t('dialogs.storyTemplates.fields.menuColor')}
										onChange={menuColor => update({menuColor})}
										value={selected.menuColor}
									/>
									<ol className="template-menu-items">
										{selected.menuItems.map((item, index) => {
											const definition = menuItemType(item.type);

											return (
												<li className="template-menu-item" key={index}>
													<div className="template-menu-item-row">
														<select
															aria-label={t('dialogs.storyTemplates.itemType')}
															onChange={e => {
																const type = menuItemType(
																	e.target.value as TemplateMenuItem['type']
																);

																updateItem(index, {
																	type: type.type,
																	label: type.defaultLabel,
																	value: undefined
																});
															}}
															value={item.type}
														>
															{menuItemTypes.map(type => (
																<option key={type.type} value={type.type}>
																	{type.name}
																</option>
															))}
														</select>
														<input
															aria-label={t('dialogs.storyTemplates.itemLabel')}
															className="template-text"
															onChange={e =>
																updateItem(index, {label: e.target.value})
															}
															placeholder={t('dialogs.storyTemplates.itemLabel')}
															type="text"
															value={item.label}
														/>
														<IconButton
															disabled={index === 0}
															icon={<IconArrowUp />}
															iconOnly
															label={t('dialogs.storyTemplates.moveUp')}
															onClick={() => moveItem(index, -1)}
														/>
														<IconButton
															disabled={index === selected.menuItems.length - 1}
															icon={<IconArrowDown />}
															iconOnly
															label={t('dialogs.storyTemplates.moveDown')}
															onClick={() => moveItem(index, 1)}
														/>
														<IconButton
															icon={<IconTrash />}
															iconOnly
															label={t('common.delete')}
															onClick={() =>
																update({
																	menuItems: selected.menuItems.filter(
																		(_, i) => i !== index
																	)
																})
															}
															variant="danger"
														/>
													</div>
													{definition.valueLabel && (
														<input
															aria-label={definition.valueLabel}
															className={
																item.type === 'code'
																	? 'template-text template-code'
																	: 'template-text'
															}
															list={
																item.type === 'link'
																	? 'story-templates-passages'
																	: undefined
															}
															onChange={e =>
																updateItem(index, {value: e.target.value})
															}
															placeholder={definition.valueLabel}
															spellCheck={false}
															type="text"
															value={item.value ?? ''}
														/>
													)}
												</li>
											);
										})}
									</ol>
									<datalist id="story-templates-passages">
										{story.passages.map(passage => (
											<option key={passage.id} value={passage.name} />
										))}
									</datalist>
									<IconButton
										icon={<IconPlus />}
										label={t('dialogs.storyTemplates.addItem')}
										onClick={() =>
											update({
												menuItems: [
													...selected.menuItems,
													{
														type: 'link',
														label: menuItemType('link').defaultLabel
													}
												]
											})
										}
									/>
								</>
							)}
						</Section>

						<Section title={t('dialogs.storyTemplates.sections.css')}>
							<p className="story-templates-hint">
								{t('dialogs.storyTemplates.cssHint')}
							</p>
							<textarea
								aria-label={t('dialogs.storyTemplates.sections.css')}
								className="template-css"
								onChange={e => update({extraCss: e.target.value})}
								placeholder={
									dialect === 'sugarcube'
										? `body[data-tags~="plantilla-${selected.id}"] .passage { letter-spacing: 0.02em; }`
										: `tw-story[tags~="plantilla-${selected.id}"] tw-passage { letter-spacing: 0.02em; }`
								}
								spellCheck={false}
								value={selected.extraCss}
							/>
						</Section>
					</>
				)}
			</div>
		</DialogCard>
	);
};
