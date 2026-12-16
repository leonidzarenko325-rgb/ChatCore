
using System;
using Microsoft.UI;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Xaml.Media.Animation;
using Microsoft.UI.Xaml.Shapes;

namespace ChatCore.App.Controls;

internal sealed class AnimatedIconButton
{
    private readonly Button _button;
    private readonly Shape _icon;
    private readonly ScaleTransform _scale;
    private readonly RotateTransform _rotation;
    private readonly Storyboard _storyboard;

    private bool _isSelected;
    private bool _isHovered;

    public bool AnimationsEnabled { get; set; } = true;

    public double HoverScale { get; set; } = 1.07;

    public double PressScale { get; set; } = 0.94;

    public double HoverRotation { get; set; }

    public Brush SelectedColor { get; set; } =
        new SolidColorBrush(Colors.White);

    public Brush NormalColor { get; set; } =
        new SolidColorBrush(Colors.LightGray);

    public Brush SelectedBackground { get; set; } =
        new SolidColorBrush(ColorHelper.FromArgb(117, 79, 52, 143));

    public Brush NormalBackground { get; set; } =
        new SolidColorBrush(Colors.Transparent);

    public AnimatedIconButton(Button button)
    {
        _button = button;

        if (button.Content is not Shape icon)
            throw new InvalidOperationException(
                "Button.Content must contain a Shape.");

        _icon = icon;

        _scale = new ScaleTransform
        {
            ScaleX = 1,
            ScaleY = 1,
            CenterX = 12,
            CenterY = 12
        };

        _rotation = new RotateTransform
        {
            Angle = 0,
            CenterX = 12,
            CenterY = 12
        };

        var group = new TransformGroup();
        group.Children.Add(_scale);
        group.Children.Add(_rotation);

        _icon.RenderTransform = group;

        _storyboard = new Storyboard();

        _button.PointerEntered += OnPointerEntered;
        _button.PointerExited += OnPointerExited;
        _button.PointerPressed += OnPointerPressed;
        _button.PointerReleased += OnPointerReleased;
    }

    public void SetSelected(bool selected)
    {
        _isSelected = selected;

        UpdateAppearance();

        if (!AnimationsEnabled)
            return;

        if (selected)
            Animate(1.05, 0, 180);
        else
            Animate(1.0, 0, 180);
    }

    public void UpdateColors(
        Brush selectedColor,
        Brush normalColor,
        Brush selectedBackground,
        Brush normalBackground)
    {
        SelectedColor = selectedColor;
        NormalColor = normalColor;
        SelectedBackground = selectedBackground;
        NormalBackground = normalBackground;

        UpdateAppearance();
    }

    private void UpdateAppearance()
    {
        _icon.Stroke = _isSelected
            ? SelectedColor
            : NormalColor;

        _button.Foreground = _icon.Stroke;

        _button.Background = _isSelected
            ? SelectedBackground
            : NormalBackground;
    }

    private void OnPointerEntered(
        object sender,
        Microsoft.UI.Xaml.Input.PointerRoutedEventArgs e)
    {
        _isHovered = true;

        if (!AnimationsEnabled)
            return;

        Animate(HoverScale, HoverRotation, 190);
    }

    private void OnPointerExited(
        object sender,
        Microsoft.UI.Xaml.Input.PointerRoutedEventArgs e)
    {
        _isHovered = false;

        if (!AnimationsEnabled)
            return;

        Animate(_isSelected ? 1.05 : 1.0, 0, 200);
    }

    private void OnPointerPressed(
        object sender,
        Microsoft.UI.Xaml.Input.PointerRoutedEventArgs e)
    {
        if (!AnimationsEnabled)
            return;

        Animate(PressScale, 0, 80);
    }

    private void OnPointerReleased(
        object sender,
        Microsoft.UI.Xaml.Input.PointerRoutedEventArgs e)
    {
        if (!AnimationsEnabled)
            return;

        Animate(
            _isHovered ? HoverScale : (_isSelected ? 1.05 : 1.0),
            _isHovered ? HoverRotation : 0,
            160);
    }

    private void Animate(
        double scale,
        double angle,
        int duration)
    {
        _storyboard.Stop();
        _storyboard.Children.Clear();

        var easing = new CubicEase
        {
            EasingMode = EasingMode.EaseOut
        };

        AddAnimation("ScaleX", _scale, scale, duration, easing);
        AddAnimation("ScaleY", _scale, scale, duration, easing);
        AddAnimation("Angle", _rotation, angle, duration, easing);

        _storyboard.Begin();
    }

    private void AddAnimation(
        string property,
        DependencyObject target,
        double value,
        int duration,
        EasingFunctionBase easing)
    {
        var animation = new DoubleAnimation
        {
            To = value,
            Duration = new Duration(
                TimeSpan.FromMilliseconds(duration)),
            EasingFunction = easing,
            EnableDependentAnimation = true
        };

        Storyboard.SetTarget(animation, target);
        Storyboard.SetTargetProperty(animation, property);

        _storyboard.Children.Add(animation);
    }
}
