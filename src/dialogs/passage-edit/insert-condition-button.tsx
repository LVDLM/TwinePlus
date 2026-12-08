import {
	IconCheck,
	IconPlus,
	IconSitemap,
	IconTrash,
	IconX
} from '@tabler/icons';
import * as React from 'react';
import {useTranslation} from 'react-i18next';
import {ButtonBar} from '../../components/container/button-bar';
import {CardContent} from '../../components/container/card';
import {CardButton} from '../../components/control/card-button';
import {IconButton} from '../../components/control/icon-button';
import {Story} from '../../store/stories';
import {
	buildCondition,
	ConditionRow,
	conditionOperators,
	describeCondition,
	isValidCondition,
	normalizeCondition
} from '../../util/story-conditions';
import {storyItems} from '../../util/story-items';
import {storySheet} from '../../util/story-sheet';
import './insert-sound-button.css';
import './insert-condition-button.css';

export interface InsertConditionButtonProps {
	disabled?: boolean;
	onInsert: (condition: string, gray: boolean) => void;
	story: Story;
}

export const InsertConditionButton: React.FC<
	InsertConditionButtonProps
> = props => {
	const {disabled, onInsert, story} = props;
	const [open, setOpen] = React.useState(false);
	const [rows, setRows] = React.useState<ConditionRow[]>([]);
	const [mode, setMode] = React.useState<'y' | 'o'>('y');
	const [gray, setGray] = React.useState(false);
	const [manual, setManual] = React.useState(false);
	const [text, setText] = React.useState('');
	const {t} = useTranslation();
	const items = React.useMemo(
		() => storyItems(story).map(i => i.nombre),
		[story.script]
	);
	const attributes = React.useMemo(
		() => storySheet(story).map(a => a.nombre),
		[story.script]
	);
	const built = buildCondition(
		rows.filter(row => row.name !== ''),
		mode
	);
	const condition = normalizeCondition(manual ? text : built);
	const valid = isValidCondition(condition);

	function newRow(): ConditionRow {
		return items.length > 0
			? {kind: 'tiene', name: items[0]}
			: {kind: 'atributo', name: attributes[0] ?? '', op: '>=', value: 1};
	}

	function changeRow(index: number, row: ConditionRow) {
		setRows(rows.map((current, i) => (i === index ? row : current)));
	}

	function setKind(index: number, kind: ConditionRow['kind']) {
		changeRow(
			index,
			kind === 'atributo'
				? {kind, name: attributes[0] ?? '', op: '>=', value: 1}
				: {kind, name: items[0] ?? ''}
		);
	}

	function handleOpen(next: boolean) {
		if (next && rows.length === 0) {
			setRows([newRow()]);
		}

		setOpen(next);
	}

	function handleSubmit(event: React.FormEvent) {
		event.preventDefault();

		if (valid) {
			onInsert(condition, gray);
			setOpen(false);
		}
	}

	return (
		<span className="insert-sound-button insert-condition-button">
			<CardButton
				ariaLabel={t('dialogs.passageEdit.visual.condition.insert')}
				disabled={disabled}
				icon={<IconSitemap />}
				label={t('dialogs.passageEdit.visual.condition.label')}
				onChangeOpen={handleOpen}
				open={open}
			>
				<form onSubmit={handleSubmit}>
					<CardContent>
						<p className="insert-sound-hint">
							{t('dialogs.passageEdit.visual.condition.hint')}
						</p>
						{items.length === 0 && attributes.length === 0 && (
							<p>{t('dialogs.passageEdit.visual.condition.nothing')}</p>
						)}
						{!manual &&
							rows.map((row, index) => (
								<div className="insert-condition-row" key={index}>
									<select
										aria-label={t('dialogs.passageEdit.visual.condition.type')}
										onChange={e =>
											setKind(index, e.target.value as ConditionRow['kind'])
										}
										value={row.kind}
									>
										<option value="tiene">
											{t('dialogs.passageEdit.visual.condition.kinds.tiene')}
										</option>
										<option value="notiene">
											{t('dialogs.passageEdit.visual.condition.kinds.notiene')}
										</option>
										<option value="atributo">
											{t('dialogs.passageEdit.visual.condition.kinds.atributo')}
										</option>
									</select>
									<select
										aria-label={t('dialogs.passageEdit.visual.condition.name')}
										onChange={e =>
											changeRow(index, {...row, name: e.target.value})
										}
										value={row.name}
									>
										{(row.kind === 'atributo' ? attributes : items).map(
											name => (
												<option key={name} value={name}>
													{name}
												</option>
											)
										)}
									</select>
									{row.kind === 'atributo' && (
										<>
											<select
												aria-label={t(
													'dialogs.passageEdit.visual.condition.operator'
												)}
												onChange={e =>
													changeRow(index, {...row, op: e.target.value})
												}
												value={row.op}
											>
												{conditionOperators.map(op => (
													<option key={op} value={op}>
														{describeCondition(op)}
													</option>
												))}
											</select>
											<input
												aria-label={t(
													'dialogs.passageEdit.visual.condition.value'
												)}
												min={0}
												onChange={e =>
													changeRow(index, {
														...row,
														value: Math.max(
															0,
															parseInt(e.target.value, 10) || 0
														)
													})
												}
												type="number"
												value={row.value}
											/>
										</>
									)}
									<button
										aria-label={t(
											'dialogs.passageEdit.visual.condition.removeRow'
										)}
										className="insert-condition-remove"
										disabled={rows.length === 1}
										onClick={() => setRows(rows.filter((_, i) => i !== index))}
										type="button"
									>
										<IconTrash size={14} />
									</button>
								</div>
							))}
						{!manual && (
							<button
								className="insert-sound-library"
								onClick={() => setRows([...rows, newRow()])}
								type="button"
							>
								<IconPlus size={12} />{' '}
								{t('dialogs.passageEdit.visual.condition.addRow')}
							</button>
						)}
						{!manual && rows.length > 1 && (
							<label>
								{t('dialogs.passageEdit.visual.condition.mode')}
								<select
									onChange={e => setMode(e.target.value as 'y' | 'o')}
									value={mode}
								>
									<option value="y">
										{t('dialogs.passageEdit.visual.condition.modes.y')}
									</option>
									<option value="o">
										{t('dialogs.passageEdit.visual.condition.modes.o')}
									</option>
								</select>
							</label>
						)}
						<label className="insert-condition-manual">
							<input
								checked={manual}
								onChange={e => {
									setManual(e.target.checked);

									if (e.target.checked) {
										setText(built);
									}
								}}
								type="checkbox"
							/>
							{t('dialogs.passageEdit.visual.condition.manual')}
						</label>
						{manual && (
							<>
								<input
									aria-label={t(
										'dialogs.passageEdit.visual.condition.expression'
									)}
									className={valid ? '' : 'invalid'}
									onChange={e => setText(e.target.value)}
									type="text"
									value={text}
								/>
								<span className="insert-sound-hint">
									{t('dialogs.passageEdit.visual.condition.manualHint')}
								</span>
							</>
						)}
						<p className="insert-condition-summary">
							{valid
								? t('dialogs.passageEdit.visual.condition.summary', {
										condition: describeCondition(condition)
									})
								: t('dialogs.passageEdit.visual.condition.invalid')}
						</p>
						<label>
							{t('dialogs.passageEdit.visual.item.mode')}
							<select
								onChange={e => setGray(e.target.value === 'gris')}
								value={gray ? 'gris' : 'ocultar'}
							>
								<option value="ocultar">
									{t('dialogs.passageEdit.visual.item.modes.ocultar')}
								</option>
								<option value="gris">
									{t('dialogs.passageEdit.visual.item.modes.gris')}
								</option>
							</select>
						</label>
					</CardContent>
					<ButtonBar>
						<IconButton
							buttonType="submit"
							disabled={!valid}
							icon={<IconCheck />}
							label={t('dialogs.passageEdit.visual.insert')}
							variant="primary"
						/>
						<IconButton
							icon={<IconX />}
							label={t('common.cancel')}
							onClick={() => setOpen(false)}
						/>
					</ButtonBar>
				</form>
			</CardButton>
		</span>
	);
};
