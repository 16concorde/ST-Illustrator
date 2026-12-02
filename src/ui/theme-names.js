export function setThemeSize(element,name,value) {
    element.style.setProperty('--miao-'+name,value);
    element.style.setProperty('--ika-'+name,'var(--miao-'+name+')');
}

export const uiThemes = Object.freeze({
    splatoon3: 'Splatoon 3',
    splatoon2: 'Splatoon 2',
    splatoon1: 'Splatoon',
    tavern: '跟随酒馆',
});

export function accountUiTheme(settings) {
    return settings.uiThemeMigrationVersion === 1 && Object.hasOwn(uiThemes, settings.uiTheme)
        ? settings.uiTheme : 'splatoon3';
}
