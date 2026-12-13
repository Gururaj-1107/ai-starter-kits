import { Workbench } from '../ops/workbench';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { call } from '../local-workspace/client';
import { Desk, useDesk } from '../local-workspace/desk';

type Ingredient = { name:string; unit:string; quantity:string };
type Recipe = { id:number; title:string; servings:number; ingredients:Ingredient[] };
function Notebook() {
  const { data, busy, error, act } = useDesk<Recipe[]>('recipes', []);
  const [results, setResults] = useState<Record<number,{ servings:number; ingredients:Ingredient[] }>>({});
  const [scaleError,setScaleError] = useState('');
  return <Desk title="Recipe Scaling Notebook" description="Save recipes and scale exact quantities without changing the originals."
    busy={busy} error={error || scaleError} loadDemo={() => void act('demo','POST')}>
    <section><h2>New recipe</h2><form onSubmit={async (event) => {
      event.preventDefault(); const form = event.currentTarget; const values = new FormData(form);
      const ingredients = String(values.get('ingredients')).split('\n').filter((line) => line.trim()).map((line) => {
        const [quantity,unit,name] = line.split('|').map((item) => item.trim());
        return {quantity,unit,name};
      });
      if (await act('recipes','POST',{title:values.get('title'),servings:Number(values.get('servings')),ingredients})) form.reset();
    }}><label>Recipe title <input name="title" maxLength={120} required /></label>
    <label>Original servings <input name="servings" type="number" min={1} max={1000} required /></label>
    <label>Ingredients, one per line as quantity | unit | name <textarea name="ingredients" placeholder="1.5 | cups | oats" required /></label>
    <button disabled={busy}>Save recipe</button></form></section>
    <section><h2>Saved recipes</h2>{data.map((recipe) => <article key={recipe.id}><h3>{recipe.title}</h3>
      <p>{recipe.servings} original servings</p>
      <ul>{recipe.ingredients.map((item,index) => <li key={index}>{item.quantity} {item.unit} {item.name}</li>)}</ul>
      <form onSubmit={async (event) => {
        event.preventDefault(); const to = Number(new FormData(event.currentTarget).get('servings')); setScaleError('');
        try {
          const scaled = await call<{servings:number;ingredients:Ingredient[]}>(`recipes/${recipe.id}/scale?servings=${to}`);
          setResults((current) => ({ ...current, [recipe.id]: scaled }));
        } catch (cause) { setScaleError((cause as Error).message); }
      }}><label>Target servings <input name="servings" type="number" min={1} max={1000} required /></label><button>Scale recipe</button></form>
      {results[recipe.id] && <div role="status"><p>For {results[recipe.id].servings} servings</p>
        <ul>{results[recipe.id].ingredients.map((item,index) => <li key={index}>{item.quantity} {item.unit} {item.name}</li>)}</ul></div>}
    </article>)}</section>
  </Desk>;
}
export default function AppScreen() {
  return <Workbench name="Test kitchen" tone="#7d4527" layout="journal">
    <Notebook />
  </Workbench>;
}

createRoot(document.getElementById('root')!).render(<AppScreen />);
