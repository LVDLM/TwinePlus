import {fireEvent, render, screen} from '@testing-library/react';
import * as React from 'react';
import {storyWithId, useStoriesContext} from '../../../store/stories';
import {FakeStateProvider, fakeStory} from '../../../test-util';
import {EditablePassageName} from '../editable-passage-name';

jest.mock('../../../components/tag/tag-grid');
jest.mock('../../../components/visible-whitespace/visible-whitespace');

const story = fakeStory(2);

const Probe: React.FC = () => {
	const {stories} = useStoriesContext();
	const current = storyWithId(stories, story.id);

	return (
		<>
			<EditablePassageName passage={current.passages[0]} story={current} />
			<output data-testid="names">
				{current.passages.map(p => p.name).join('|')}
			</output>
		</>
	);
};

function setup() {
	story.passages[0].name = 'Uno';
	story.passages[1].name = 'Dos';

	return render(
		<FakeStateProvider stories={[story]}>
			<Probe />
		</FakeStateProvider>
	);
}

describe('<EditablePassageName>', () => {
	it('shows the name and only edits it after a double click', () => {
		setup();
		expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
		fireEvent.click(screen.getByText('Uno'));
		expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
		fireEvent.doubleClick(screen.getByText('Uno'));
		expect(screen.getByRole('textbox')).toHaveValue('Uno');
	});

	it('renames with Enter', () => {
		setup();
		fireEvent.doubleClick(screen.getByText('Uno'));
		fireEvent.change(screen.getByRole('textbox'), {target: {value: 'Nuevo'}});
		fireEvent.keyDown(screen.getByRole('textbox'), {key: 'Enter'});
		expect(screen.getByTestId('names')).toHaveTextContent('Nuevo|Dos');
		expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
	});

	it('cancels with Escape', () => {
		setup();
		fireEvent.doubleClick(screen.getByText('Uno'));
		fireEvent.change(screen.getByRole('textbox'), {target: {value: 'Nuevo'}});
		fireEvent.keyDown(screen.getByRole('textbox'), {key: 'Escape'});
		expect(screen.getByTestId('names')).toHaveTextContent('Uno|Dos');
	});

	it('refuses empty names and names already in use', () => {
		setup();
		fireEvent.doubleClick(screen.getByText('Uno'));
		fireEvent.change(screen.getByRole('textbox'), {target: {value: 'Dos'}});
		expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
		fireEvent.keyDown(screen.getByRole('textbox'), {key: 'Enter'});
		expect(screen.getByTestId('names')).toHaveTextContent('Uno|Dos');
		fireEvent.doubleClick(screen.getByText('Uno'));
		fireEvent.change(screen.getByRole('textbox'), {target: {value: '  '}});
		fireEvent.keyDown(screen.getByRole('textbox'), {key: 'Enter'});
		expect(screen.getByTestId('names')).toHaveTextContent('Uno|Dos');
	});
});
